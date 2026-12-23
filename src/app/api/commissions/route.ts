import { route, json } from "@/lib/api";
import { db } from "@/lib/db";
import { isManager } from "@/lib/auth";

/** Managers see every commission; agents see their own. Totals per status for the payout view. */
export const GET = route("user", async (req, user) => {
  const status = new URL(req.url).searchParams.get("status");
  const where = { organizationId: user.organizationId, ...(isManager(user) ? {} : { userId: user.id }), ...(status && ["pending", "approved", "paid", "void"].includes(status) ? { status } : {}) };
  const [commissions, totals] = await Promise.all([
    db.commission.findMany({ where, include: { deal: { select: { id: true, title: true, value: true, stage: true, leadId: true } }, user: { select: { name: true } }, partner: { select: { name: true } } }, orderBy: { createdAt: "desc" }, take: 500 }),
    db.commission.groupBy({ by: ["status"], where: { organizationId: user.organizationId, ...(isManager(user) ? {} : { userId: user.id }) }, _sum: { amount: true } }),
  ]);
  return json({ commissions, totals: Object.fromEntries(totals.map((t) => [t.status, t._sum.amount ?? 0])) });
});
