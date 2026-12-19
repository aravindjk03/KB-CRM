/** A5 — Best time to call: learns the hours when this agency's leads actually pick up (Beta-smoothed answer rates). */
import { db } from "../db";
import { loadModel, saveModel } from "./store";
import { localHour } from "../settings";

export type CallTimeModel = { attempts: number[]; answered: number[]; total: number };

export async function trainCallTime(organizationId: string, timezone: string) {
  const calls = await db.call.findMany({
    where: { organizationId, direction: "OUTBOUND", createdAt: { gte: new Date(Date.now() - 180 * 86400_000) }, status: { in: ["completed", "no-answer", "busy", "failed", "canceled"] } },
    select: { createdAt: true, durationSec: true, outcome: true, status: true },
    take: 50000,
  });
  const attempts = new Array(24).fill(0);
  const answered = new Array(24).fill(0);
  for (const c of calls) {
    const h = localHour(timezone, c.createdAt);
    attempts[h]++;
    if (c.status === "completed" && (c.durationSec ?? 0) > 10 && c.outcome !== "voicemail") answered[h]++;
  }
  const model: CallTimeModel = { attempts, answered, total: calls.length };
  await saveModel(organizationId, "calltime", model, { calls: calls.length });
  return { calls: calls.length };
}

export function answerRate(m: CallTimeModel, hour: number) {
  const overall = m.total ? m.answered.reduce((a, b) => a + b, 0) / m.total : 0.4;
  const prior = 4; // pseudo-calls pulling sparse hours toward the overall rate
  return (m.answered[hour] + overall * prior) / (m.attempts[hour] + prior);
}

export const MIN_CALLS = 30;

/**
 * Earliest moment at/after `after` (within 24h, inside allowed hours) whose answer rate is
 * within 85% of the best allowed hour. With too little history, returns `after` unchanged.
 */
export function bestTimeFrom(m: CallTimeModel | null, after: Date, timezone: string, allowed: (hour: number) => boolean): Date {
  if (!m || m.total < MIN_CALLS) return after;
  const slots: { at: Date; rate: number }[] = [];
  for (let i = 0; i < 24; i++) {
    const at = i === 0 ? after : new Date(Math.floor(after.getTime() / 3600_000) * 3600_000 + i * 3600_000 + 5 * 60_000);
    const h = localHour(timezone, at);
    if (allowed(h)) slots.push({ at, rate: answerRate(m, h) });
  }
  if (!slots.length) return after;
  const best = Math.max(...slots.map((s) => s.rate));
  return slots.find((s) => s.rate >= best * 0.85)!.at;
}

export async function bestCallTime(organizationId: string, timezone: string, after: Date, allowed: (hour: number) => boolean) {
  return bestTimeFrom(await loadModel<CallTimeModel>(organizationId, "calltime"), after, timezone, allowed);
}
