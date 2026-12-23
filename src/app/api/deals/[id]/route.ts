import { route, body, json, HttpError } from "@/lib/api";
import { db } from "@/lib/db";
import { isManager } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { dealPatch, updateDeal } from "@/lib/deals";
import { dealScope } from "@/lib/deals";

type Ctx = { params: Promise<{ id: string }> };

export const GET = route("user", async (_req, user, ctx: Ctx) => {
  const deal = await db.deal.findFirst({
    where: { id: (await ctx.params).id, ...dealScope(user) },
    include: { lead: { select: { id: true, name: true } }, property: { select: { id: true, title: true } }, owner: { select: { id: true, name: true } }, payments: { orderBy: { createdAt: "asc" } }, commissions: { include: { user: { select: { name: true } }, partner: { select: { name: true } } } }, documents: { select: { id: true, filename: true, kind: true, size: true, createdAt: true } } },
  });
  if (!deal) throw new HttpError(404, "Deal not found");
  return json({ deal });
});

export const PATCH = route("user", async (req, user, ctx: Ctx) => {
  const deal = await db.deal.findFirst({ where: { id: (await ctx.params).id, ...dealScope(user) } });
  if (!deal) throw new HttpError(404, "Deal not found");
  const patch = await body(req, dealPatch);
  if (!isManager(user)) {
    if (patch.ownerId !== undefined) throw new HttpError(403, "Only a manager can reassign a deal");
    if (deal.stage === "closed" || deal.stage === "cancelled") throw new HttpError(403, "Only a manager can reopen or edit a closed deal");
  }
  return json({ deal: await updateDeal(user.organization, deal, patch, user) });
});

export const DELETE = route("manager", async (_req, user, ctx: Ctx) => {
  const deal = await db.deal.findFirst({ where: { id: (await ctx.params).id, organizationId: user.organizationId } });
  if (!deal) throw new HttpError(404, "Deal not found");
  if (await db.commission.count({ where: { dealId: deal.id, status: "paid" } })) throw new HttpError(409, "This deal has paid commissions; cancel it instead of deleting it");
  await db.deal.delete({ where: { id: deal.id } });
  await audit(user.organizationId, { type: "user", id: user.id, label: user.email }, "deal.delete", { type: "deal", id: deal.id }, { title: deal.title, value: deal.value, leadId: deal.leadId });
  return json({ ok: true });
});
