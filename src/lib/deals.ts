import { z } from "zod";
import type { Deal, Organization } from "@prisma/client";
import { db } from "./db";
import { HttpError } from "./errors";
import { getSettings } from "./settings";
import { logActivity, notify } from "./activity";
import { audit, type Actor } from "./audit";
import { changeStage } from "./leads";
import { money } from "./format";
import { isManager, leadScope, type CurrentUser } from "./auth";
import { optionalId } from "./validators";

/** Deals a user may see: managers see all; agents see deals they own or on leads they can see. */
export function dealScope(user: CurrentUser) {
  if (isManager(user)) return { organizationId: user.organizationId };
  return { organizationId: user.organizationId, OR: [{ ownerId: user.id }, { lead: leadScope(user) }] };
}


/** Transaction stages for Indian (and most) residential deals. */
export const DEAL_STAGES = ["negotiation", "token_paid", "agreement", "registration", "closed", "cancelled"] as const;
export type DealStage = (typeof DEAL_STAGES)[number];
export const OPEN_STAGES: DealStage[] = ["negotiation", "token_paid", "agreement", "registration"];

const MONEY = z.coerce.number().int().min(0).max(2_000_000_000);
const day = z.string().datetime({ offset: true }).or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((v) => !isNaN(Date.parse(v)), "Not a real date"));
const toDate = (v: string | null | undefined) => (v ? new Date(v.length === 10 ? `${v}T00:00:00Z` : v) : v === null ? null : undefined);

export const dealInput = z.object({
  leadId: z.string().min(1).max(40),
  propertyId: optionalId,
  title: z.string().trim().min(1).max(160),
  kind: z.enum(["sale", "rent", "lease"]).default("sale"),
  value: MONEY,
  bookingAmount: MONEY.nullable().optional(),
  expectedCloseDate: day.nullable().optional(),
  notes: z.string().trim().max(5000).nullable().optional(),
  ownerId: optionalId,
  // optional payment plan; defaults to token + balance when a booking amount is given
  payments: z.array(z.object({ label: z.string().trim().min(1).max(80), amount: MONEY, dueDate: day.nullable().optional() })).max(24).optional(),
});

export const dealPatch = z.object({
  title: z.string().trim().min(1).max(160).optional(),
  stage: z.enum(DEAL_STAGES).optional(),
  value: MONEY.optional(),
  bookingAmount: MONEY.nullable().optional(),
  expectedCloseDate: day.nullable().optional(),
  agreementDate: day.nullable().optional(),
  cancelReason: z.string().trim().max(300).nullable().optional(),
  notes: z.string().trim().max(5000).nullable().optional(),
  ownerId: optionalId,
});

export const paymentInput = z.object({ label: z.string().trim().min(1).max(80), amount: MONEY, dueDate: day.nullable().optional(), reference: z.string().trim().max(80).nullable().optional() });

const commissionAmount = (value: number, pct: number) => Math.round((value * pct) / 100);

/** Creates a deal for a lead the caller can see, with its payment plan and commissions. */
export async function createDeal(org: Organization, actor: { id: string; email: string }, input: z.infer<typeof dealInput>, leadWhere: object) {
  const lead = await db.lead.findFirst({ where: { id: input.leadId, ...leadWhere } });
  if (!lead) throw new HttpError(404, "Lead not found");
  if (input.propertyId && !(await db.property.findFirst({ where: { id: input.propertyId, organizationId: org.id }, select: { id: true } }))) throw new HttpError(400, "Unknown property");
  const ownerId = input.ownerId ?? lead.assignedToId ?? actor.id;
  if (!(await db.user.findFirst({ where: { id: ownerId, organizationId: org.id }, select: { id: true } }))) throw new HttpError(400, "Unknown agent");
  if (input.bookingAmount != null && input.bookingAmount > input.value) throw new HttpError(400, "Booking amount can't exceed the deal value");

  const plan =
    input.payments ??
    (input.bookingAmount
      ? [
          { label: "Token / booking amount", amount: input.bookingAmount, dueDate: null },
          { label: "Balance", amount: input.value - input.bookingAmount, dueDate: input.expectedCloseDate ?? null },
        ]
      : []);
  const agentPct = getSettings(org).commissions.agentPct;
  const partner = lead.partnerId ? await db.channelPartner.findFirst({ where: { id: lead.partnerId, organizationId: org.id } }) : null;

  const deal = await db.deal.create({
    data: {
      organizationId: org.id,
      leadId: lead.id,
      propertyId: input.propertyId ?? null,
      ownerId,
      title: input.title,
      kind: input.kind,
      value: input.value,
      bookingAmount: input.bookingAmount ?? null,
      expectedCloseDate: toDate(input.expectedCloseDate) ?? null,
      notes: input.notes ?? null,
      payments: { create: plan.map((p) => ({ label: p.label, amount: p.amount, dueDate: toDate(p.dueDate) ?? null })) },
      commissions: {
        create: [
          ...(agentPct > 0 ? [{ organizationId: org.id, userId: ownerId, pct: agentPct, amount: commissionAmount(input.value, agentPct) }] : []),
          ...(partner ? [{ organizationId: org.id, partnerId: partner.id, pct: partner.commissionPct, amount: commissionAmount(input.value, partner.commissionPct) }] : []),
        ],
      },
    },
    include: { payments: true, commissions: true },
  });
  await logActivity({ organizationId: org.id, leadId: lead.id, userId: actor.id, type: "system", title: `Deal opened: ${deal.title}`, body: `Value ${money(deal.value, org.currency)}` });
  await audit(org.id, { type: "user", id: actor.id, label: actor.email }, "deal.create", { type: "deal", id: deal.id }, { leadId: lead.id, value: deal.value });
  // A deal on a fresh lead means they are negotiating
  if (["NEW", "CONTACTED", "QUALIFIED", "VISIT_SCHEDULED", "VISITED"].includes(lead.stage)) await changeStage(org, lead.id, "NEGOTIATION", actor.id);
  return deal;
}

/** Applies a patch; stage changes cascade to the lead's pipeline stage and to commissions. */
export async function updateDeal(org: Organization, deal: Deal, patch: z.infer<typeof dealPatch>, actor: { id: string; email: string }) {
  if (patch.ownerId && !(await db.user.findFirst({ where: { id: patch.ownerId, organizationId: org.id }, select: { id: true } }))) throw new HttpError(400, "Unknown agent");
  const value = patch.value ?? deal.value;
  const booking = patch.bookingAmount === undefined ? deal.bookingAmount : patch.bookingAmount;
  if (booking != null && booking > value) throw new HttpError(400, "Booking amount can't exceed the deal value");
  if (patch.stage === "cancelled" && !(patch.cancelReason ?? deal.cancelReason)) throw new HttpError(400, "Give a reason for cancelling the deal");
  const stageChanged = patch.stage && patch.stage !== deal.stage;
  const updated = await db.deal.update({
    where: { id: deal.id },
    data: {
      title: patch.title,
      stage: patch.stage,
      value: patch.value,
      bookingAmount: patch.bookingAmount,
      expectedCloseDate: toDate(patch.expectedCloseDate),
      agreementDate: toDate(patch.agreementDate) ?? (patch.stage === "agreement" && !deal.agreementDate ? new Date() : undefined),
      cancelReason: patch.cancelReason,
      notes: patch.notes,
      ownerId: patch.ownerId,
      ...(stageChanged ? { closedAt: patch.stage === "closed" || patch.stage === "cancelled" ? new Date() : null } : {}),
    },
  });
  // Pending commissions follow the deal value; cancelled deals void them
  if (patch.value !== undefined && patch.value !== deal.value) {
    for (const c of await db.commission.findMany({ where: { dealId: deal.id, status: "pending" } })) {
      await db.commission.update({ where: { id: c.id }, data: { amount: commissionAmount(value, c.pct) } });
    }
  }
  if (stageChanged) {
    if (patch.stage === "cancelled") await db.commission.updateMany({ where: { dealId: deal.id, status: { in: ["pending", "approved"] } }, data: { status: "void" } });
    if (patch.stage === "closed") await db.commission.updateMany({ where: { dealId: deal.id, status: "pending" }, data: { status: "approved" } });
    await logActivity({ organizationId: org.id, leadId: deal.leadId, userId: actor.id, type: "stage_change", title: `Deal “${deal.title}”: ${deal.stage} → ${patch.stage}`, body: patch.cancelReason ?? undefined });
    // Keep the lead's pipeline in step with its furthest deal
    const leadStage = patch.stage === "closed" ? "CLOSED_WON" : patch.stage === "token_paid" || patch.stage === "agreement" || patch.stage === "registration" ? "BOOKED" : null;
    if (leadStage) {
      const lead = await db.lead.findFirst({ where: { id: deal.leadId, organizationId: org.id }, select: { stage: true } });
      const rank = (st: string) => ["NEW", "CONTACTED", "QUALIFIED", "VISIT_SCHEDULED", "VISITED", "NEGOTIATION", "BOOKED", "CLOSED_WON"].indexOf(st);
      if (lead && lead.stage !== "CLOSED_LOST" && rank(lead.stage) < rank(leadStage)) await changeStage(org, deal.leadId, leadStage, actor.id, { dealValue: value });
    }
  }
  await audit(org.id, { type: "user", id: actor.id, label: actor.email } as Actor, "deal.update", { type: "deal", id: deal.id }, JSON.parse(JSON.stringify(patch)));
  return updated;
}

/** Daily: remind deal owners about payments due in the next 3 days or overdue (once per payment per day). */
export async function paymentReminders(orgId: string) {
  const soon = new Date(Date.now() + 3 * 86400_000);
  const due = await db.dealPayment.findMany({
    where: { paidAt: null, dueDate: { lte: soon }, deal: { organizationId: orgId, stage: { in: OPEN_STAGES } } },
    include: { deal: { include: { lead: { select: { name: true } } } } },
    take: 500,
  });
  let sent = 0;
  for (const p of due) {
    if (!p.deal.ownerId) continue;
    const overdue = p.dueDate! < new Date();
    await notify({
      organizationId: orgId,
      userId: p.deal.ownerId,
      title: `${overdue ? "Overdue" : "Due soon"}: ${p.label} for ${p.deal.lead.name}`,
      body: `${p.deal.title} · ${p.amount} due ${p.dueDate!.toISOString().slice(0, 10)}`,
      link: `/app/leads/${p.deal.leadId}`,
    });
    sent++;
  }
  return sent;
}
