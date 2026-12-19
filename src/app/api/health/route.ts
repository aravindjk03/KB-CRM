/** Liveness: the process is up. Used by load balancers / orchestrators. Never touches the database. */
export const dynamic = "force-dynamic";
export function GET() {
  return Response.json({ status: "ok", uptime: Math.round(process.uptime()) }, { headers: { "Cache-Control": "no-store" } });
}
