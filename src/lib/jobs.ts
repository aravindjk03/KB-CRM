import type { Prisma } from "@prisma/client";
import { db } from "./db";

/**
 * Postgres-backed durable job queue. Jobs survive restarts, retry with backoff,
 * and are processed by `npm run worker` (long-running) or GET /api/cron (serverless schedulers).
 */

export async function enqueue(
  organizationId: string,
  type: string,
  payload: Prisma.InputJsonValue = {},
  opts: { runAt?: Date; delaySeconds?: number; dedupeKey?: string; maxAttempts?: number } = {},
) {
  const runAt = opts.runAt ?? new Date(Date.now() + (opts.delaySeconds ?? 0) * 1000);
  if (opts.dedupeKey) {
    const existing = await db.job.findUnique({ where: { dedupeKey: opts.dedupeKey } });
    if (existing) return existing;
  }
  return db.job.create({
    data: { organizationId, type, payload, runAt, dedupeKey: opts.dedupeKey, maxAttempts: opts.maxAttempts ?? 3 },
  });
}

export async function cancelJobs(organizationId: string, type: string, leadId: string) {
  await db.job.updateMany({
    where: { organizationId, type, status: "PENDING", payload: { path: ["leadId"], equals: leadId } },
    data: { status: "CANCELLED" },
  });
}

type Handler = (payload: Record<string, unknown>, organizationId: string) => Promise<void>;

let handlers: Record<string, Handler> | null = null;

async function getHandlers(): Promise<Record<string, Handler>> {
  if (!handlers) handlers = (await import("./automation")).JOB_HANDLERS;
  return handlers;
}

/** Claims and runs due jobs. Returns number processed. */
export async function processDueJobs(limit = 20): Promise<number> {
  const due = await db.job.findMany({
    where: { status: "PENDING", runAt: { lte: new Date() } },
    orderBy: { runAt: "asc" },
    take: limit,
  });
  const h = await getHandlers();
  let n = 0;
  for (const job of due) {
    const claimed = await db.job.updateMany({
      where: { id: job.id, status: "PENDING" },
      data: { status: "RUNNING", attempts: { increment: 1 } },
    });
    if (claimed.count === 0) continue; // another worker took it
    n++;
    const handler = h[job.type];
    try {
      if (!handler) throw new Error(`No handler for job type ${job.type}`);
      await handler(job.payload as Record<string, unknown>, job.organizationId);
      await db.job.update({ where: { id: job.id }, data: { status: "DONE", lastError: null } });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      const attempts = job.attempts + 1;
      const failed = attempts >= job.maxAttempts;
      await db.job.update({
        where: { id: job.id },
        data: {
          status: failed ? "FAILED" : "PENDING",
          lastError: msg.slice(0, 2000),
          runAt: new Date(Date.now() + 60_000 * 2 ** attempts),
        },
      });
      console.error(`[job ${job.type} ${job.id}] attempt ${attempts} failed: ${msg}`);
    }
  }
  // Recover jobs stuck in RUNNING (worker crashed) after 10 minutes
  await db.job.updateMany({
    where: { status: "RUNNING", updatedAt: { lt: new Date(Date.now() - 10 * 60_000) } },
    data: { status: "PENDING" },
  });
  return n;
}

/** Schedules once-per-day jobs for every organization (idempotent via dedupeKey). */
export async function scheduleDailyJobs() {
  const day = new Date().toISOString().slice(0, 10);
  await (await import("./ratelimit")).sweepRateLimits();
  const orgs = await db.organization.findMany({ select: { id: true } });
  for (const o of orgs) {
    await enqueue(o.id, "revive_leads", {}, { dedupeKey: `revive:${o.id}:${day}` });
    await enqueue(o.id, "daily_briefings", {}, { dedupeKey: `briefing:${o.id}:${day}` });
    await enqueue(o.id, "lifecycle_triggers", {}, { dedupeKey: `lifecycle:${o.id}:${day}` });
    await enqueue(o.id, "train_models", {}, { dedupeKey: `train:${o.id}:${day}` });
    await enqueue(o.id, "retention", {}, { dedupeKey: `retention:${o.id}:${day}` });
    await enqueue(o.id, "reencrypt_secrets", {}, { dedupeKey: `reencrypt:${o.id}:${day}` });
    await enqueue(o.id, "visit_risk", {}, { dedupeKey: `visit_risk:${o.id}:${day}` });
  }
}
