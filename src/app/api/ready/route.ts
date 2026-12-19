import { db } from "@/lib/db";

/** Readiness: can serve traffic (database reachable). Rolling deploys only switch traffic once this is 200. */
export const dynamic = "force-dynamic";
export async function GET() {
  const started = Date.now();
  try {
    await db.$queryRaw`SELECT 1`;
    return Response.json({ status: "ready", dbMs: Date.now() - started }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ status: "unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
