import { Prisma, type Job } from "@prisma/client";
import { db } from "./db";

/**
 * Postgres-backed durable job queue. Jobs survive restarts, retry with backoff,
 * and are processed by `npm run worker` (long-running) or GET /api/cron (serverless schedulers).
 *
 * Claims are leased: a worker takes a batch with FOR UPDATE SKIP LOCKED (so concurrent
 * workers never fetch the same rows), marks each job RUNNING with `lockedUntil`, and renews
 * the lease while the handler runs. Only jobs whose lease has expired (worker died) are
 * recovered, and a recovered job that has used up its attempts is FAILED, not re-run forever.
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
  train_models: -5,
  retention: -5,
  reencrypt_secrets: -5,
};

/** Lease length per job type; renewed every third of it while the handler is still running. */
const LEASE_MS: Record<string, number> = { train_models: 30 * 60_000, match_property: 15 * 60_000, retention: 15 * 60_000 };
const DEFAULT_LEASE_MS = 5 * 60_000;
const leaseFor = (type: string) => LEASE_MS[type] ?? DEFAULT_LEASE_MS;

export async function enqueue(
  organizationId: string,
  type: string,
  payload: Prisma.InputJsonValue = {},
  opts: { runAt?: Date; delaySeconds?: number; dedupeKey?: string; maxAttempts?: number; priority?: number } = {},
) {
  const runAt = opts.runAt ?? new Date(Date.now() + (opts.delaySeconds ?? 0) * 1000);
  if (opts.dedupeKey) {
    const existing = await db.job.findUnique({ where: { dedupeKey: opts.dedupeKey } });
    if (existing) return existing;
  }
  try {
    return await db.job.create({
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

type Handler = (payload: Record<string, unknown>, organizationId: string) => Promise<void>;
type FailureHook = (payload: Record<string, unknown>, organizationId: string, error: string) => Promise<void>;

let registry: { handlers: Record<string, Handler>; onFailed: Record<string, FailureHook> } | null = null;

async function getRegistry() {
  if (!registry) {
    const m = await import("./automation");
    registry = { handlers: m.JOB_HANDLERS, onFailed: m.JOB_FAILURE_HOOKS };
  }
  return registry;
}

/**
 * Claims up to `limit` due jobs, fairly across organizations: candidates are locked with
 * SKIP LOCKED, then taken round-robin per organization so one tenant's flood (a 5,000-row
 * import, a listing blast) cannot starve everyone else's speed-to-lead jobs.
 */
async function claim(limit: number, onlyOrgId?: string): Promise<Job[]> {
  return db.$transaction(async (tx) => {
    const candidates = await tx.$queryRaw<{ id: string; organizationId: string; type: string }[]>`
      SELECT "id", "organizationId", "type" FROM "Job"
      WHERE "status" = 'PENDING' AND "runAt" <= now()
        ${onlyOrgId ? Prisma.sql`AND "organizationId" = ${onlyOrgId}` : Prisma.empty}
      ORDER BY "priority" DESC, "runAt" ASC
      LIMIT ${limit * 5}
      FOR UPDATE SKIP LOCKED`;
    const byOrg = new Map<string, typeof candidates>();
    for (const c of candidates) {
      const list = byOrg.get(c.organizationId) ?? [];
      list.push(c);
      byOrg.set(c.organizationId, list);
    }
    const picked: typeof candidates = [];
    while (picked.length < limit && byOrg.size) {
      for (const [org, list] of byOrg) {
        const next = list.shift();
        if (next) picked.push(next);
        if (!list.length) byOrg.delete(org);
        if (picked.length >= limit) break;
      }
    }
    const jobs: Job[] = [];
    for (const c of picked) {
      jobs.push(
        await tx.job.update({
          where: { id: c.id },
          data: { status: "RUNNING", attempts: { increment: 1 }, lockedUntil: new Date(Date.now() + leaseFor(c.type)) },
        }),
      );
    }
    return jobs;
  });
}

async function runJob(job: Job, reg: NonNullable<typeof registry>) {
  const handler = reg.handlers[job.type];
  const lease = leaseFor(job.type);
  // Keep the lease alive while the handler works, so long jobs are never "recovered" mid-run.
  const renew = setInterval(() => {
    db.job
      .updateMany({ where: { id: job.id, status: "RUNNING" }, data: { lockedUntil: new Date(Date.now() + lease) } })
      .catch((e) => console.error(`[job ${job.type} ${job.id}] lease renewal failed`, e instanceof Error ? e.message : e));
  }, Math.max(1000, Math.floor(lease / 3)));
  try {
    if (!handler) throw new Error(`No handler for job type ${job.type}`);
    await handler(job.payload as Record<string, unknown>, job.organizationId);
    await db.job.update({ where: { id: job.id }, data: { status: "DONE", lastError: null, lockedUntil: null } });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    const failed = job.attempts >= job.maxAttempts; // job.attempts already includes this attempt
    await db.job.update({
      where: { id: job.id },
      data: {
        status: failed ? "FAILED" : "PENDING",
        lastError: msg.slice(0, 2000),
        lockedUntil: null,
        runAt: new Date(Date.now() + 60_000 * 2 ** job.attempts),
      },
    });
    console.error(`[job ${job.type} ${job.id} org ${job.organizationId}] attempt ${job.attempts}/${job.maxAttempts} failed: ${msg}`);
    if (failed) await onFinalFailure(job, msg, reg);
  } finally {
    clearInterval(renew);
  }
}

async function onFinalFailure(job: Pick<Job, "id" | "type" | "payload" | "organizationId">, msg: string, reg: NonNullable<typeof registry>) {
  const hook = reg.onFailed[job.type];
  if (!hook) return;
  try {
    await hook(job.payload as Record<string, unknown>, job.organizationId, msg);
  } catch (e) {
    console.error(`[job ${job.type} ${job.id}] failure hook threw`, e instanceof Error ? e.message : e);
  }
}

/**
 * Claims and runs due jobs (up to `concurrency` at a time). Returns number processed.
 * `organizationId` restricts processing to one tenant (used by tests and per-tenant tooling).
 */
export async function processDueJobs(limit = 20, opts: { concurrency?: number; organizationId?: string } = {}): Promise<number> {
  await recoverExpiredLeases();
  const jobs = await claim(limit, opts.organizationId);
  if (!jobs.length) return 0;
  const reg = await getRegistry();
  const concurrency = Math.max(1, opts.concurrency ?? Number(process.env.WORKER_CONCURRENCY ?? 4));
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(concurrency, jobs.length) }, async () => {
      while (i < jobs.length) await runJob(jobs[i++], reg);
    }),
  );
  return jobs.length;
}

/** Jobs whose worker died mid-run: re-queue them, or FAIL them if they have no attempts left. */
export async function recoverExpiredLeases() {
  const now = new Date();
  const dead = await db.job.findMany({
    where: { status: "RUNNING", OR: [{ lockedUntil: { lt: now } }, { lockedUntil: null, updatedAt: { lt: new Date(now.getTime() - 30 * 60_000) } }] },
    take: 100,
  });
  if (!dead.length) return 0;
  const reg = await getRegistry();
  for (const j of dead) {
    const failed = j.attempts >= j.maxAttempts;
    const r = await db.job.updateMany({
      where: { id: j.id, status: "RUNNING", updatedAt: j.updatedAt },
      data: { status: failed ? "FAILED" : "PENDING", lockedUntil: null, lastError: `${j.lastError ? `${j.lastError}\n` : ""}worker stopped while running this job`.slice(-2000) },
    });
    if (r.count && failed) await onFinalFailure(j, "worker stopped while running this job", reg);
  }
  return dead.length;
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
    await enqueue(o.id, "payment_reminders", {}, { dedupeKey: `payments:${o.id}:${day}` });
  }
}
