import { headers } from "next/headers";
import { requestIdFrom } from "./request-id";

/** The id src/proxy.ts gave the current request (or a new one outside a request, e.g. in a job). */
export async function currentRequestId(): Promise<string> {
  try {
    return requestIdFrom((await headers()).get("x-request-id"));
  } catch {
    return crypto.randomUUID();
  }
}

/** One JSON line per error, so logs can be searched by the request id a user quotes. */
export function logError(event: string, e: unknown, fields: Record<string, unknown> = {}) {
  const error = e instanceof Error ? { name: e.name, message: e.message, stack: e.stack } : { message: String(e) };
  console.error(JSON.stringify({ level: "error", time: new Date().toISOString(), event, ...fields, error }));
}
