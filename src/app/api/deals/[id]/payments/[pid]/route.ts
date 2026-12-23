import { z } from "zod";
import { route, body, json, HttpError } from "@/lib/api";
import { db } from "@/lib/db";
import { logActivity } from "@/lib/activity";
import { money } from "@/lib/format";
import { dealScope } from "@/lib/deals";

type Ctx = { params: Promise<{ id: string; pid: string }> };

async function load(user: Parameters<typeof dealScope>[0], ctx: Ctx) {
  const { id, pid } = await ctx.params;
  const payment = await db.dealPayment.findFirst({ where: { id: pid, dealId: id, deal: dealScope(user) }, include: { deal: true } });
  if (!payment) throw new HttpError(404, "Payment not found");
  return payment;
}

/** Mark received (with a receipt / UTR reference) or un-mark. */
export const PATCH = route("user", async (req, user, ctx: Ctx) => {
  const p = await load(user, ctx);
  const { paid, reference } = await body(req, z.object({ paid: z.boolean(), reference: z.string().trim().max(80).nullable().optional() }));
  const payment = await db.dealPayment.update({ where: { id: p.id }, data: { paidAt: paid ? (p.paidAt ?? new Date()) : null, reference: reference === undefined ? undefined : reference } });
  if (paid && !p.paidAt) await logActivity({ organizationId: user.organizationId, leadId: p.deal.leadId, userId: user.id, type: "system", title: `Payment received: ${p.label}`, body: `${money(p.amount, user.organization.currency)}${reference ? ` · ref ${reference}` : ""}` });
  return json({ payment });
});

export const DELETE = route("manager", async (_req, user, ctx: Ctx) => {
  const p = await load(user, ctx);
  if (p.paidAt) throw new HttpError(409, "A received payment can't be deleted; un-mark it first");
  await db.dealPayment.delete({ where: { id: p.id } });
  return json({ ok: true });
});
