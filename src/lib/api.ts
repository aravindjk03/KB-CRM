import { NextResponse } from "next/server";
import { ZodError, type ZodType } from "zod";
import { currentUser, isAdmin, isManager, type CurrentUser } from "./auth";

import Anthropic from "@anthropic-ai/sdk";
import { HttpError } from "./errors";
import { AiUnavailableError } from "./ai";
import { SecretsUnreadableError } from "./settings";
import { currentRequestId, logError } from "./log";
export { HttpError };

export function json(data: unknown, init?: number | ResponseInit) {
  return NextResponse.json(data, typeof init === "number" ? { status: init } : init);
}

type Level = "user" | "manager" | "admin";

/** Wraps a route handler with auth + uniform error handling. */
export function route<Ctx = unknown>(
  level: Level,
  handler: (req: Request, user: CurrentUser, ctx: Ctx) => Promise<Response>,
) {
  return async (req: Request, ctx: Ctx) => {
    try {
      assertSameOrigin(req);
      const user = await currentUser();
      if (!user) throw new HttpError(401, "Not signed in");
      if (level === "manager" && !isManager(user)) throw new HttpError(403, "Manager access required");
      if (level === "admin" && !isAdmin(user)) throw new HttpError(403, "Admin access required");
      return await handler(req, user, ctx);
    } catch (e) {
      return errorResponse(e);
    }
  };
}

export async function errorResponse(e: unknown) {
  if (e instanceof HttpError) return json({ error: e.message }, e.status);
  if (e instanceof ZodError) return json({ error: "Invalid input", issues: e.issues }, 400);
  if (e instanceof AiUnavailableError) return json({ error: e.message }, 503);
  if (e instanceof SecretsUnreadableError) return json({ error: e.message }, 409);
  if (e instanceof Anthropic.APIError) {
    logError("ai.error", e, { requestId: await currentRequestId(), status: e.status });
    return json({ error: e.status === 401 ? "AI key is invalid — update it in Settings, under Integrations" : "The AI service is temporarily unavailable, please retry" }, 502);
  }
  if (e instanceof Error && e.message.startsWith("AI ")) return json({ error: e.message }, 502);
  return internalError(e);
}

/** The reference is in the message as well, so whoever sees it on screen can quote it to support. */
async function internalError(e: unknown) {
  const requestId = await currentRequestId();
  logError("request.failed", e, { requestId });
  return json({ error: `Something went wrong on our side. Please try again. Reference: ${requestId}`, requestId }, { status: 500, headers: { "x-request-id": requestId } });
}

/** For webhooks and other routes that answer in their own format: anything they don't catch becomes a standard error response. */
export function safely<A extends unknown[]>(handler: (...args: A) => Promise<Response>) {
  return async (...args: A) => {
    try {
      return await handler(...args);
    } catch (e) {
      return errorResponse(e);
    }
  };
}

/** CSRF defence in depth (on top of SameSite=Lax cookies): state-changing requests must come from our own origin. */
export function assertSameOrigin(req: Request) {
  if (req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS") return;
  const origin = req.headers.get("origin");
  if (!origin) return; // non-browser clients (no ambient cookies from other sites)
  const allowed = new Set([new URL(req.url).origin]);
  if (process.env.APP_URL) allowed.add(new URL(process.env.APP_URL).origin);
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host");
  if (host) allowed.add(`${new URL(req.url).protocol}//${host}`);
  if (!allowed.has(origin)) throw new HttpError(403, "Cross-site request blocked");
}

export async function body<T>(req: Request, schema: ZodType<T>): Promise<T> {
  if (!(req.headers.get("content-type") || "").toLowerCase().includes("application/json")) throw new HttpError(415, "Content-Type must be application/json");
  return schema.parse(parseJson(await req.text()));
}

/** PostgreSQL text can't hold a NUL character or half of a surrogate pair, so they are dropped here instead of failing on save. */
export function parseJson(text: string): unknown {
  try {
    return JSON.parse(text, (_key, v) => (typeof v === "string" ? v.replaceAll("\0", "").toWellFormed() : v));
  } catch {
    throw new HttpError(400, "Body must be JSON");
  }
}

export const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Api-Key",
  "Access-Control-Expose-Headers": "X-Request-Id",
};
