import { db } from "@/lib/db";
import { queueStats } from "@/lib/jobs";

/** Readiness: can serve traffic (database reachable). Rolling deploys only switch traffic once this is 200. */
export const dynamic = "force-dynamic";
export async function GET() {
  const started = Date.now();
  try {
    await db.$queryRaw`SELECT 1`;
    const dbMs = Date.now() - started;
    // Informational only (never fails readiness): a growing oldestDueSeconds means the worker is down or stalled.
    const queue = await queueStats().catch(() => null);
    return Response.json({ status: "ready", dbMs, queue }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ status: "unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
