import { Prisma } from "@prisma/client";
import { db } from "./db";

/**
 * The job queue's front door: adding, cancelling, retrying and counting jobs.
 * Anything may import this. Running jobs lives in ./jobs, which imports every handler (and through
 * them most of the app), so feature code must never import ./jobs: that is what used to create
 * import cycles between leads, jobs and automation (tests/unit/import-cycles.test.ts keeps them out).
 */

/** Customer-facing, latency-sensitive work runs ahead of batch jobs. */
const PRIORITY: Record<string, number> = {
  welcome: 10,
  ai_call: 10,
  assistant_reply: 10,
  missed_call_message: 10,
  login_alert: 10,
  resend_message: 8,
  visit_reminder: 8,
  post_call_analysis: 5,
  match_notify: 3,
  lead_import: -2,
  scan_duplicates: -5,
  train_models: -5,
  retention: -5,
  reencrypt_secrets: -5,
};

export async function enqueue(
  organizationId: string,
  type: string,
  payload: Prisma.InputJsonValue = {},
  opts: { runAt?: Date; delaySeconds?: number; dedupeKey?: string; maxAttempts?: number; priority?: number; tx?: Prisma.TransactionClient } = {},
) {
  const runAt = opts.runAt ?? new Date(Date.now() + (opts.delaySeconds ?? 0) * 1000);
  const client = opts.tx ?? db; // pass `tx` to queue the job only if the surrounding transaction commits
  if (opts.dedupeKey) {
    const existing = await client.job.findUnique({ where: { dedupeKey: opts.dedupeKey } });
    if (existing) return existing;
  }
  try {
    return await client.job.create({
      data: {
        organizationId,
        type,
        payload,
        runAt,
        dedupeKey: opts.dedupeKey,
        maxAttempts: opts.maxAttempts ?? 3,
        priority: opts.priority ?? PRIORITY[type] ?? 0,
      },
    });
  } catch (e) {
    // Two processes enqueued the same dedupeKey at once: the other one won, which is what we wanted.
    if (opts.dedupeKey && e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return db.job.findUniqueOrThrow({ where: { dedupeKey: opts.dedupeKey } });
    }
    throw e;
  }
}

export async function cancelJobs(organizationId: string, type: string, leadId: string) {
  await db.job.updateMany({
    where: { organizationId, type, status: "PENDING", payload: { path: ["leadId"], equals: leadId } },
    data: { status: "CANCELLED" },
  });
}

/** Puts a FAILED job back in the queue (admin "retry"). */
export async function retryJob(organizationId: string, id: string) {
  const r = await db.job.updateMany({
    where: { id, organizationId, status: "FAILED" },
    data: { status: "PENDING", attempts: 0, runAt: new Date(), lastError: null },
  });
  return r.count === 1;
}

/** Queue health for readiness checks and dashboards. */
export async function queueStats() {
  const [pending, failed24h, oldest] = await Promise.all([
    db.job.count({ where: { status: "PENDING", runAt: { lte: new Date() } } }),
    db.job.count({ where: { status: "FAILED", updatedAt: { gte: new Date(Date.now() - 86400_000) } } }),
    db.job.findFirst({ where: { status: "PENDING", runAt: { lte: new Date() } }, orderBy: { runAt: "asc" }, select: { runAt: true } }),
  ]);
  return { duePending: pending, failedLast24h: failed24h, oldestDueSeconds: oldest ? Math.round((Date.now() - oldest.runAt.getTime()) / 1000) : 0 };
}
