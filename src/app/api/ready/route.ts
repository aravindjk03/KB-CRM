import { db } from "@/lib/db";
import { queueStats } from "@/lib/queue";
import { checkEnv } from "@/lib/env";
import { currentRequestId, logError } from "@/lib/log";

/** Readiness: can serve traffic (database reachable). Rolling deploys only switch traffic once this is 200. */
export const dynamic = "force-dynamic";
export async function GET() {
  const started = Date.now();
  try {
    await db.$queryRaw`SELECT 1`;
    const dbMs = Date.now() - started;
    // Informational only (never fails readiness): a growing oldestDueSeconds means the worker is down or stalled.
    const queue = await queueStats().catch(() => null);
    // Only how many settings need attention: which ones is in the startup log, not on a public address.
    const { errors, warnings } = checkEnv(process.env);
    return Response.json({ status: "ready", dbMs, queue, config: { errors: errors.length, warnings: warnings.length } }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    logError("ready.database_unreachable", e, { requestId: await currentRequestId() });
    return Response.json({ status: "unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
