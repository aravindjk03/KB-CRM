import { route, json } from "@/lib/api";
import { db } from "@/lib/db";

/** Background jobs that gave up, so an admin can see what didn't happen and retry it. */
export const GET = route("admin", async (req, user) => {
  const status = new URL(req.url).searchParams.get("status") === "PENDING" ? "PENDING" : "FAILED";
  const [jobs, counts] = await Promise.all([
    db.job.findMany({
      where: { organizationId: user.organizationId, status },
      select: { id: true, type: true, attempts: true, maxAttempts: true, lastError: true, runAt: true, updatedAt: true, payload: true },
      orderBy: { updatedAt: "desc" },
      take: 100,
    }),
    db.job.groupBy({ by: ["status"], where: { organizationId: user.organizationId, updatedAt: { gte: new Date(Date.now() - 7 * 86400_000) } }, _count: true }),
  ]);
  return json({
    // only ids from the payload (no message bodies)
    jobs: jobs.map((j) => ({ ...j, payload: undefined, leadId: (j.payload as { leadId?: string } | null)?.leadId ?? null, lastError: j.lastError?.slice(0, 300) ?? null })),
    last7Days: Object.fromEntries(counts.map((c) => [c.status, c._count])),
  });
});
