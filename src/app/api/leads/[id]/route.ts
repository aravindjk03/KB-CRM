import { z } from "zod";
import { route, body, json, HttpError } from "@/lib/api";
import { db } from "@/lib/db";
import { isManager, leadScope } from "@/lib/auth";
import { changeStage, publicLead, rescore } from "@/lib/leads";
import { countryCodeFor, normalizePhone } from "@/lib/phone";
import { audit } from "@/lib/audit";
import { logActivity } from "@/lib/activity";
import { emitEvent } from "@/lib/webhooks";
import { optionalId, wholeNumber } from "@/lib/validators";

type Ctx = { params: Promise<{ id: string }> };

const patch = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  phone: z.string().trim().max(30).nullable().optional(),
  email: z.string().trim().email().nullable().optional().or(z.literal("")),
  stage: z.enum(["NEW", "CONTACTED", "QUALIFIED", "VISIT_SCHEDULED", "VISITED", "NEGOTIATION", "BOOKED", "CLOSED_WON", "CLOSED_LOST"]).optional(),
  lostReason: z.string().max(200).optional(),
  dealValue: wholeNumber.nonnegative().optional(),
  intent: z.enum(["buy", "rent", "sell", "invest"]).nullable().optional(),
  budgetMin: wholeNumber.nonnegative().nullable().optional(),
  budgetMax: wholeNumber.nonnegative().nullable().optional(),
  locations: z.array(z.string().max(80)).optional(),
  propertyTypes: z.array(z.string().max(40)).optional(),
  bedrooms: z.coerce.number().int().min(0).max(20).nullable().optional(),
  timeline: z.string().max(60).nullable().optional(),
  needsLoan: z.boolean().nullable().optional(),
  notes: z.string().max(5000).nullable().optional(),
  tags: z.array(z.string().max(40)).optional(),
  assignedToId: optionalId,
  nextFollowUpAt: z.string().datetime({ offset: true }).nullable().optional(),
  doNotContact: z.boolean().optional(),
  consentCall: z.boolean().optional(),
  consentWhatsapp: z.boolean().optional(),
  consentSms: z.boolean().optional(),
  consentEmail: z.boolean().optional(),
  isSpam: z.boolean().optional(),
});

async function getLead(id: string, user: Parameters<typeof leadScope>[0]) {
  const lead = await db.lead.findFirst({ where: { id, ...leadScope(user) } });
  if (!lead) throw new HttpError(404, "Lead not found");
  return lead;
}

export const GET = route("user", async (_req, user, ctx: Ctx) => {
  const lead = await getLead((await ctx.params).id, user);
  return json({ lead: publicLead(lead) });
});

export const PATCH = route("user", async (req, user, ctx: Ctx) => {
  const lead = await getLead((await ctx.params).id, user);
  const { stage, lostReason, dealValue, nextFollowUpAt, ...rest } = await body(req, patch);
  if (rest.assignedToId !== undefined && !isManager(user)) throw new HttpError(403, "Only managers can reassign leads");
  // Consent is a legal record: agents may withdraw it (honour a request), only managers may grant it back.
  const CONSENT = ["doNotContact", "consentCall", "consentWhatsapp", "consentSms", "consentEmail"] as const;
  const consentChanges = CONSENT.filter((k) => rest[k] !== undefined && rest[k] !== lead[k]);
  const grants = consentChanges.filter((k) => (k === "doNotContact" ? rest[k] === false : rest[k] === true));
  if (grants.length && !isManager(user)) throw new HttpError(403, "Only managers can re-enable contact for a lead who opted out");
  if (rest.assignedToId) {
    const agent = await db.user.findFirst({ where: { id: rest.assignedToId, organizationId: user.organizationId } });
    if (!agent) throw new HttpError(400, "Unknown agent");
    await logActivity({ organizationId: user.organizationId, leadId: lead.id, userId: user.id, type: "assignment", title: `Reassigned to ${agent.name}` });
  }
  await db.lead.update({
    where: { id: lead.id },
    data: {
      ...rest,
      email: rest.email === "" ? null : rest.email,
      ...(rest.phone !== undefined ? { phoneNormalized: normalizePhone(rest.phone, countryCodeFor(user.organization)) } : {}),
      ...(nextFollowUpAt !== undefined ? { nextFollowUpAt: nextFollowUpAt ? new Date(nextFollowUpAt) : null } : {}),
      ...(dealValue !== undefined ? { dealValue } : {}),
    },
  });
  if (consentChanges.length) {
    await audit(user.organizationId, { type: "user", id: user.id, label: user.email }, "lead.consent_changed", { type: "lead", id: lead.id }, Object.fromEntries(consentChanges.map((k) => [k, { from: lead[k], to: rest[k] }])));
    await logActivity({ organizationId: user.organizationId, leadId: lead.id, userId: user.id, type: "system", title: "Contact preferences changed", body: consentChanges.map((k) => `${k}: ${lead[k]} → ${rest[k]}`).join("\n") });
  }
  if (stage) await changeStage(user.organization, lead.id, stage, user.id, { lostReason, dealValue });
  await rescore(lead.id);
  const updated = await db.lead.findUniqueOrThrow({ where: { id: lead.id } });
  await emitEvent(user.organizationId, "lead.updated", publicLead(updated));
  return json({ lead: updated });
});

export const DELETE = route("manager", async (_req, user, ctx: Ctx) => {
  const lead = await getLead((await ctx.params).id, user);
  await db.lead.delete({ where: { id: lead.id } });
  return json({ ok: true });
});
