import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { z } from "zod";
import type { Organization } from "@prisma/client";
import { getSecrets } from "./settings";

/**
 * Central Claude wrapper. Every AI feature (voice agent, WhatsApp assistant,
 * scoring, summaries, briefings, listing writer, NL analytics) goes through here.
 *
 * - Model is configurable via AI_MODEL (default claude-opus-5-5) and, for the
 *   latency-sensitive voice agent, AI_VOICE_MODEL.
 * - Server-side refusal fallbacks are enabled ("default" routing).
 * - Tenants can bring their own Anthropic key (Settings, under Integrations); otherwise
 *   the platform key (ANTHROPIC_API_KEY) is used.
 */

export const AI_MODEL = process.env.AI_MODEL || "claude-opus-5-5";
export const AI_VOICE_MODEL = process.env.AI_VOICE_MODEL || AI_MODEL;

const clients = new Map<string, Anthropic>();

export class AiUnavailableError extends Error {
  constructor() {
    super("AI is not configured: set ANTHROPIC_API_KEY or add a key in Settings, under Integrations");
  }
}

function client(org: Pick<Organization, "secrets">): Anthropic {
  const key = getSecrets(org).anthropicApiKey;
  if (!key) throw new AiUnavailableError();
  let c = clients.get(key);
  if (!c) {
    // Bounded: a hung request must never stall the worker or a webhook (SDK default is 10 minutes).
    c = new Anthropic({ apiKey: key, maxRetries: 2, timeout: Number(process.env.AI_TIMEOUT_MS ?? 60_000) });
    clients.set(key, c);
  }
  return c;
}

export function aiConfigured(org: Pick<Organization, "secrets">) {
  return Boolean(getSecrets(org).anthropicApiKey);
}

type Effort = "low" | "medium" | "high";

/** Structured output: returns data validated against the zod schema. */
export async function aiJSON<S extends z.ZodType>(
  org: Pick<Organization, "secrets">,
  opts: { system: string; prompt: string; schema: S; effort?: Effort; model?: string; maxTokens?: number; timeoutMs?: number; maxRetries?: number },
): Promise<z.infer<S>> {
  const reqOpts = opts.timeoutMs !== undefined || opts.maxRetries !== undefined ? { timeout: opts.timeoutMs, maxRetries: opts.maxRetries } : undefined;
  const res = await client(org).beta.messages.parse({
    model: opts.model ?? AI_MODEL,
    max_tokens: opts.maxTokens ?? 8000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system: opts.system,
    messages: [{ role: "user", content: opts.prompt }],
    output_config: { effort: opts.effort ?? "low", format: betaZodOutputFormat(opts.schema) },
  }, reqOpts);
  if (res.stop_reason === "refusal") throw new Error("AI declined this request");
  if (res.parsed_output == null) throw new Error(`AI returned unparseable output (stop_reason=${res.stop_reason})`);
  return res.parsed_output as z.infer<S>;
}

/** Plain text completion. */
export async function aiText(
  org: Pick<Organization, "secrets">,
  opts: { system: string; prompt: string; effort?: Effort; model?: string; maxTokens?: number },
): Promise<string> {
  const res = await client(org).beta.messages.create({
    model: opts.model ?? AI_MODEL,
    max_tokens: opts.maxTokens ?? 8000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system: opts.system,
    messages: [{ role: "user", content: opts.prompt }],
    output_config: { effort: opts.effort ?? "low" },
  });
  if (res.stop_reason === "refusal") throw new Error("AI declined this request");
  return res.content
    .flatMap((b) => (b.type === "text" ? [b.text] : []))
    .join("")
    .trim();
}
