import { z } from "zod";
import type { Lead, LeadStage, Organization, Prisma } from "@prisma/client";
import { db } from "./db";
import { countryCodeFor, normalizePhone } from "./phone";
import { looksLikeSpam, ruleScore } from "./scoring";
import { logActivity, notifyLeadOwner } from "./activity";
import { enqueue } from "./queue";
import { emitEvent } from "./webhooks";
import { getSettings, nextContactWindow } from "./settings";
import { checkLimit } from "./billing";
import { HttpError } from "./errors";
import { learnedSpamCheck } from "./ml/spam";
import { wholeNumber } from "./validators";

export const leadInput = z.object({
  name: z.string().trim().min(1).max(120),
  phone: z.string().trim().max(30).optional().nullable(),
  email: z.string().trim().email().max(200).optional().nullable().or(z.literal("")),
  source: z.string().trim().max(60).optional(),
  intent: z.enum(["buy", "rent", "sell", "invest"]).optional().nullable(),
  budgetMin: wholeNumber.nonnegative().optional().nullable(),
  budgetMax: wholeNumber.nonnegative().optional().nullable(),
  locations: z.array(z.string().trim().max(80)).max(20).optional(),
  propertyTypes: z.array(z.string().trim().max(40)).max(10).optional(),
  bedrooms: z.coerce.number().int().min(0).max(20).optional().nullable(),
  timeline: z.string().trim().max(60).optional().nullable(),
  needsLoan: z.boolean().optional().nullable(),
  language: z.string().trim().max(40).optional().nullable(),
  notes: z.string().trim().max(5000).optional().nullable(),
  tags: z.array(z.string().trim().max(40)).max(20).optional(),
  propertyId: z.string().optional().nullable(), // property they enquired about
  externalId: z.string().max(120).optional().nullable(),
  consent: z.boolean().optional(), // explicit marketing consent from the form
});

export type LeadInput = z.infer<typeof leadInput>;

export type CreateLeadResult = { lead: Lead; duplicate: boolean; spam: string | null };

/**
 * The single entry point for every new lead (UI, API, widget, Facebook, WhatsApp, partners, referrals).
 * Dedupes, spam-checks, scores, assigns, then kicks off the speed-to-lead automation.
 */
export async function createLead(
  org: Organization,
  input: LeadInput,
  ctx: {
    userId?: string | null;
    partnerId?: string | null;
    referredById?: string | null;
    skipAutomation?: boolean;
    /** One of many rows in an import: nobody enquired just now, so staff get one summary instead of a notification per lead. */
    bulk?: boolean;
    /** Per-channel consent known from the context (e.g. they messaged us on WhatsApp first). */
    consent?: Partial<Record<"whatsapp" | "sms" | "email" | "call", boolean>>;
    /** Runs in the transaction that saves the lead, so the caller's own bookkeeping commits (or rolls back) with it. */
    inTx?: (tx: Prisma.TransactionClient, outcome: "created" | "duplicate") => Promise<void>;
  } = {},
): Promise<CreateLeadResult> {
  const phoneNormalized = normalizePhone(input.phone, countryCodeFor(org));
  const email = input.email ? input.email.toLowerCase() : null;
  const source = input.source || "manual";

  // 1. Spam check and plan limit are evaluated up front (they don't need the intake lock).
  let spam = looksLikeSpam({ ...input, email });
  const learned = await learnedSpamCheck(org, { name: input.name, email, source, notes: input.notes ?? null, phoneNormalized });
  if (!spam && learned !== null && learned >= 0.9) spam = `matches spam your team flagged before (${Math.round(learned * 100)}%)`;
  // Over the plan limit: a real customer enquiry is never thrown away. Staff get the upgrade
  // prompt; enquiries from forms/webhooks are stored, flagged, and not automated.
  let overQuota = false;
  let limitError: unknown = null;
  try {
    await checkLimit(org, "leads");
  } catch (e) {
    if (!(e instanceof HttpError) || e.status !== 402 || ctx.userId) limitError = e;
    else overQuota = true;
  }

  const data: Prisma.LeadUncheckedCreateInput = {
    organizationId: org.id,
    name: input.name,
    phone: input.phone || null,
    phoneNormalized,
    email,
    source,
    intent: input.intent ?? null,
    budgetMin: input.budgetMin ?? null,
    budgetMax: input.budgetMax ?? null,
    locations: input.locations ?? [],
    propertyTypes: input.propertyTypes ?? [],
    bedrooms: input.bedrooms ?? null,
    timeline: input.timeline ?? null,
    needsLoan: input.needsLoan ?? null,
    language: input.language ?? null,
    notes: input.notes ?? null,
    tags: overQuota ? Array.from(new Set([...(input.tags ?? []), "over_quota"])) : input.tags ?? [],
    externalId: input.externalId ?? null,
    isSpam: Boolean(spam),
    spamProb: learned,
    partnerId: ctx.partnerId ?? null,
    referredById: ctx.referredById ?? null,
    // Opt-in only (TRAI/DPDP): consent must be given explicitly; nothing is assumed.
    consentWhatsapp: ctx.consent?.whatsapp ?? input.consent === true,
    consentSms: ctx.consent?.sms ?? input.consent === true,
    consentEmail: ctx.consent?.email ?? input.consent === true,
    consentCall: ctx.consent?.call ?? input.consent === true,
  };
  const { score, reasons } = ruleScore(data as Partial<Lead>);
  data.score = score;
  data.scoreReason = reasons.join(", ");

  // 2. Dedupe + create, serialised per (org, phone) and (org, email) with transaction-scoped
  // advisory locks: two simultaneous submissions of the same person (double-tap, webhook retry,
  // two web replicas) produce one lead. Everything inside uses the one transaction connection.
  const lockKeys = Array.from(new Set([phoneNormalized, email].filter(Boolean).map((k) => `lead:${org.id}:${k}`))).sort();
  const { lead: created, existing } = await db.$transaction(
    async (tx) => {
      for (const key of lockKeys) await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${key}))`;
      const or: Prisma.LeadWhereInput[] = [];
      if (phoneNormalized) or.push({ phoneNormalized });
      if (email) or.push({ email });
      const found = or.length ? await tx.lead.findFirst({ where: { organizationId: org.id, anonymizedAt: null, OR: or }, orderBy: { createdAt: "asc" } }) : null;
      if (found) {
        const merged = await tx.lead.update({
          where: { id: found.id },
          data: {
            phone: found.phone ?? input.phone,
            phoneNormalized: found.phoneNormalized ?? phoneNormalized,
            email: found.email ?? email,
            budgetMin: found.budgetMin ?? input.budgetMin,
            budgetMax: found.budgetMax ?? input.budgetMax,
            intent: found.intent ?? input.intent,
            timeline: input.timeline ?? found.timeline,
            locations: Array.from(new Set([...found.locations, ...(input.locations ?? [])])),
            propertyTypes: Array.from(new Set([...found.propertyTypes, ...(input.propertyTypes ?? [])])),
            // A re-enquiry on a lost lead revives it
            stage: found.stage === "CLOSED_LOST" ? "NEW" : found.stage,
            heatScore: { increment: 2 },
            // A fresh, explicit opt-in on the form re-grants consent; it is never silently removed here.
            ...(input.consent === true && !found.doNotContact ? { consentWhatsapp: true, consentSms: true, consentEmail: true, consentCall: true } : {}),
          },
        });
        await ctx.inTx?.(tx, "duplicate");
        return { lead: merged, existing: true };
      }
      if (limitError) throw limitError;
      const lead = await tx.lead.create({ data });
      await ctx.inTx?.(tx, "created");
      return { lead, existing: false };
    },
    { timeout: 30_000, maxWait: 15_000 },
  );

  if (existing) {
    if (input.propertyId) await linkProperty(org.id, created.id, input.propertyId);
    await logActivity({
      organizationId: org.id,
      leadId: created.id,
      userId: ctx.userId,
      type: "system",
      title: `Re-enquiry via ${source}`,
      body: input.notes ?? undefined,
      meta: { partnerId: ctx.partnerId ?? null },
    });
    await rescore(created.id);
    if (!ctx.bulk) await notifyLeadOwner(created, `${created.name} enquired again`, `New enquiry via ${source}. Strike while they're warm.`);
    return { lead: created, duplicate: true, spam: null };
  }

  let lead = created;
  if (input.propertyId) await linkProperty(org.id, lead.id, input.propertyId);
  await logActivity({
    organizationId: org.id,
    leadId: lead.id,
    userId: ctx.userId,
    type: "system",
    title: `Lead created from ${source}`,
    body: spam ? `Flagged as possible spam: ${spam}` : input.notes ?? undefined,
  });

  // 3. Auto-assign
  if (!spam) lead = (await autoAssign(org, lead, getSettings(org).routing.strategy, ctx.bulk)) ?? lead;

  await emitEvent(org.id, "lead.created", publicLead(lead));
  if (!spam) await enqueue(org.id, "ml_new_lead", { leadId: lead.id, ...(ctx.bulk ? { bulk: true } : {}) }, { delaySeconds: 2, priority: ctx.bulk ? -3 : undefined });

  // 4. Speed-to-lead automation
  if (overQuota) {
    await notifyLeadOwner(lead, `${lead.name} arrived over your plan's lead limit`, "The enquiry is saved but automations were not started. Upgrade in Settings, under Billing.");
  } else if (!spam && !ctx.skipAutomation) await startSpeedToLead(org, lead);

  return { lead, duplicate: false, spam };
}

export async function startSpeedToLead(org: Organization, lead: Lead) {
  const s = getSettings(org).automation;
  const window = nextContactWindow(org);
  // Instant welcome (messages respect quiet hours too)
  await enqueue(org.id, "welcome", { leadId: lead.id }, { runAt: window, dedupeKey: `welcome:${lead.id}` });
  if (s.aiCallEnabled && lead.phoneNormalized && lead.consentCall) {
    const callAt = new Date(Math.max(window.getTime(), Date.now() + s.aiCallDelaySeconds * 1000));
    await enqueue(org.id, "ai_call", { leadId: lead.id, attempt: 1 }, { runAt: callAt, dedupeKey: `ai_call:${lead.id}:1` });
  }
  await enqueue(org.id, "match_lead", { leadId: lead.id }, { delaySeconds: 5 });
  await enqueue(org.id, "enroll_sequences", { leadId: lead.id, trigger: "lead_created" }, { delaySeconds: 10 });
}

async function linkProperty(organizationId: string, leadId: string, propertyId: string) {
  const p = await db.property.findFirst({ where: { id: propertyId, organizationId } });
  if (!p) return;
  await db.leadProperty.upsert({
    where: { leadId_propertyId: { leadId, propertyId } },
    create: { leadId, propertyId, matchScore: 100, status: "interested" },
    update: { status: "interested" },
  });
}

/** Picks an agent: area/language match first, then least-recently-assigned (round robin). */
export async function autoAssign(org: Organization, lead: Lead, strategy: "round_robin" | "area_match", quiet = false) {
  const agents = await db.user.findMany({
    where: { organizationId: org.id, active: true, role: { in: ["AGENT", "MANAGER", "TELECALLER", "OWNER", "ADMIN"] } },
    orderBy: [{ lastAssignedAt: { sort: "asc", nulls: "first" } }],
  });
  if (!agents.length) return null;
  // Prefer field agents over owners/admins when any exist
  const field = agents.filter((a) => a.role === "AGENT" || a.role === "TELECALLER");
  let pool = field.length ? field : agents;
  if (strategy === "area_match") {
    const locs = lead.locations.map((l) => l.toLowerCase());
    const byArea = pool.filter((a) => a.areas.some((ar) => locs.some((l) => l.includes(ar.toLowerCase()) || ar.toLowerCase().includes(l))));
    const byLang = lead.language ? pool.filter((a) => a.languages.map((x) => x.toLowerCase()).includes(lead.language!.toLowerCase())) : [];
    const both = byArea.filter((a) => byLang.includes(a));
    pool = both.length ? both : byArea.length ? byArea : byLang.length ? byLang : pool;
  }
  const agent = pool[0];
  await db.user.update({ where: { id: agent.id }, data: { lastAssignedAt: new Date() } });
  const updated = await db.lead.update({ where: { id: lead.id }, data: { assignedToId: agent.id } });
  await logActivity({ organizationId: org.id, leadId: lead.id, type: "assignment", title: `Assigned to ${agent.name}` });
  if (!quiet) await notifyLeadOwner(updated, `New lead: ${lead.name}`, `Source: ${lead.source}. Score ${lead.score}.`);
  return updated;
}

export async function rescore(leadId: string) {
  const lead = await db.lead.findUnique({ where: { id: leadId } });
  if (!lead) return;
  const { score, reasons } = ruleScore(lead);
  // Keep AI bonus already applied by call analysis (stored as tag ai:+N)
  const bonus = lead.tags.map((t) => /^ai:([+-]?\d+)$/.exec(t)).find(Boolean);
  const final = Math.max(0, Math.min(100, score + (bonus ? Number(bonus[1]) : 0)));
  await db.lead.update({ where: { id: leadId }, data: { score: final, scoreReason: reasons.join(", ") } });
}

export async function changeStage(org: Organization, leadId: string, stage: LeadStage, userId?: string | null, extra?: { lostReason?: string; dealValue?: number }) {
  const lead = await db.lead.findFirstOrThrow({ where: { id: leadId, organizationId: org.id } });
  if (lead.stage === stage) return lead;
  // Conditional update: of two concurrent identical stage changes only one "wins" (and awards points).
  const moved = await db.lead.updateMany({
    where: { id: leadId, organizationId: org.id, stage: lead.stage },
    data: { stage, lostReason: extra?.lostReason ?? lead.lostReason, dealValue: extra?.dealValue ?? lead.dealValue, ...(stage === "CLOSED_WON" || stage === "CLOSED_LOST" ? { closedAt: new Date() } : {}) },
  });
  const updated = await db.lead.findUniqueOrThrow({ where: { id: leadId } });
  if (!moved.count) return updated;
  await logActivity({
    organizationId: org.id,
    leadId,
    userId,
    type: "stage_change",
    title: `Stage: ${lead.stage} → ${stage}`,
    body: extra?.lostReason ? `Reason: ${extra.lostReason}` : undefined,
  });
  if (userId && (stage === "BOOKED" || stage === "CLOSED_WON")) {
    // once per lead per milestone: toggling BOOKED → NEGOTIATION → BOOKED earns nothing extra
    const tag = `pts:${stage}`;
    const award = await db.lead.updateMany({ where: { id: leadId, NOT: { tags: { has: tag } } }, data: { tags: { push: tag } } });
    if (award.count) await db.user.update({ where: { id: userId }, data: { points: { increment: 20 } } });
  }
  if (stage === "CLOSED_LOST") await enqueue(org.id, "enroll_sequences", { leadId, trigger: "lost" });
  if (stage === "CLOSED_WON") {
    // Ask happy clients for referrals a week after closing
    await enqueue(org.id, "referral_ask", { leadId }, { delaySeconds: 7 * 86400, dedupeKey: `referral_ask:${leadId}` });
  }
  await rescore(leadId);
  await emitEvent(org.id, "lead.stage_changed", { ...publicLead(updated), previousStage: lead.stage });
  return updated;
}

/** Shape exposed via API/webhooks (no internal fields). */
export function publicLead(l: Lead) {
  return {
    id: l.id,
    name: l.name,
    phone: l.phoneNormalized ?? l.phone,
    email: l.email,
    source: l.source,
    stage: l.stage,
    score: l.score,
    intent: l.intent,
    budgetMin: l.budgetMin,
    budgetMax: l.budgetMax,
    locations: l.locations,
    propertyTypes: l.propertyTypes,
    bedrooms: l.bedrooms,
    timeline: l.timeline,
    assignedToId: l.assignedToId,
    externalId: l.externalId,
    createdAt: l.createdAt,
    updatedAt: l.updatedAt,
  };
}
