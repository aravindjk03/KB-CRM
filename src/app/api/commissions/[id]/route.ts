import { z } from "zod";
import { route, body, json, HttpError } from "@/lib/api";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";

type Ctx = { params: Promise<{ id: string }> };

// pending → approved → paid; anything unpaid → void. Paid is final (reverse it with a new adjustment, not an edit).
const NEXT: Record<string, string[]> = { pending: ["approved", "void"], approved: ["paid", "pending", "void"], void: ["pending"], paid: [] };

export const PATCH = route("manager", async (req, user, ctx: Ctx) => {
  const c = await db.commission.findFirst({ where: { id: (await ctx.params).id, organizationId: user.organizationId } });
  if (!c) throw new HttpError(404, "Commission not found");
  const { status, pct } = await body(req, z.object({ status: z.enum(["pending", "approved", "paid", "void"]).optional(), pct: z.number().min(0).max(20).optional() }));
  if (status && status !== c.status && !NEXT[c.status].includes(status)) throw new HttpError(409, `A ${c.status} commission can't be marked ${status}`);
  if (pct !== undefined && c.status === "paid") throw new HttpError(409, "A paid commission can't be changed");
  const deal = pct !== undefined ? await db.deal.findUniqueOrThrow({ where: { id: c.dealId }, select: { value: true } }) : null;
  // conditional on the status we read, so two managers can't double-pay
  const r = await db.commission.updateMany({
    where: { id: c.id, status: c.status },
    data: { status, paidAt: status === "paid" ? new Date() : undefined, ...(deal && pct !== undefined ? { pct, amount: Math.round((deal.value * pct) / 100) } : {}) },
  });
  if (!r.count) throw new HttpError(409, "This commission was just changed by someone else; reload");
  await audit(user.organizationId, { type: "user", id: user.id, label: user.email }, "commission.update", { type: "commission", id: c.id }, { from: c.status, to: status ?? c.status, pct });
  return json({ commission: await db.commission.findUnique({ where: { id: c.id } }) });
});
