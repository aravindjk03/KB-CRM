import { route, body, json, HttpError } from "@/lib/api";
import { db } from "@/lib/db";
import { paymentInput } from "@/lib/deals";
import { dealScope } from "@/lib/deals";

type Ctx = { params: Promise<{ id: string }> };

export const POST = route("user", async (req, user, ctx: Ctx) => {
  const deal = await db.deal.findFirst({ where: { id: (await ctx.params).id, ...dealScope(user) } });
  if (!deal) throw new HttpError(404, "Deal not found");
  const p = await body(req, paymentInput);
  if ((await db.dealPayment.count({ where: { dealId: deal.id } })) >= 48) throw new HttpError(400, "Too many payment milestones on one deal");
  const payment = await db.dealPayment.create({ data: { dealId: deal.id, label: p.label, amount: p.amount, dueDate: p.dueDate ? new Date(p.dueDate) : null, reference: p.reference ?? null } });
  return json({ payment }, 201);
});
