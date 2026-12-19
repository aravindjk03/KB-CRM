/**
 * Wires the offline models into day-to-day work. Everything here is CPU-only, token-free and
 * best-effort: a failure never blocks the message, lead or note that triggered it.
 */
import type { Lead, Message, Organization, Prisma } from "@prisma/client";
import { db } from "../db";
import { getSettings } from "../settings";
import { logActivity, notifyLeadOwner } from "../activity";
import { rescore } from "../leads";
import { classifyIntent, trainIntent, type Intent } from "./intent";
import { extractRequirements, type Extracted } from "./extract";
import { spamProbability, trainSpam } from "./spam";
import { scoreWin, trainWin } from "./win";
import { noShowRisk, trainNoShow } from "./noshow";
import { trainCallTime } from "./calltime";
import { findDuplicatesFor, scanDuplicates } from "./dupes";

const ACT_THRESHOLD = 0.6;

export const INTENT_LABEL: Record<Intent, string> = {
  wants_visit: "wants a site visit",
  price_question: "asked about price",
  reschedule: "wants to reschedule",
  not_interested: "not interested",
  callback_request: "asked for a call back",
  confirm: "confirmed",
  other: "general",
};

async function gazetteer(organizationId: string) {
  const [props, leads] = await Promise.all([
    db.property.findMany({ where: { organizationId }, select: { locality: true, city: true }, distinct: ["locality", "city"], take: 2000 }),
    db.lead.findMany({ where: { organizationId, locations: { isEmpty: false } }, select: { locations: true }, take: 2000, orderBy: { updatedAt: "desc" } }),
  ]);
  return Array.from(new Set([...props.flatMap((p) => [p.locality, p.city]), ...leads.flatMap((l) => l.locations)].filter(Boolean)));
}

/** A2: fills requirements the lead hasn't given yet (never overwrites what an agent entered). */
export async function applyExtraction(org: Organization, lead: Lead, text: string, source: string, userId?: string | null) {
  if (!getSettings(org).ml.autoExtract || !text.trim()) return null;
  const x: Extracted = extractRequirements(text, await gazetteer(org.id));
  const data: Prisma.LeadUpdateInput = {};
  const filled: string[] = [];
  if (x.budgetMax && !lead.budgetMax) (data.budgetMax = x.budgetMax), filled.push("budget");
  if (x.budgetMin && !lead.budgetMin) (data.budgetMin = x.budgetMin), filled.push("min budget");
  if (x.bedrooms !== undefined && lead.bedrooms == null) (data.bedrooms = x.bedrooms), filled.push(`${x.bedrooms}BHK`);
  if (x.intent && !lead.intent) (data.intent = x.intent), filled.push(x.intent);
  if (x.timeline && !lead.timeline) (data.timeline = x.timeline), filled.push(`timeline: ${x.timeline}`);
  if (x.needsLoan !== undefined && lead.needsLoan == null) (data.needsLoan = x.needsLoan), filled.push(x.needsLoan ? "needs loan" : "no loan");
  const newLocs = (x.locations ?? []).filter((l) => !lead.locations.map((y) => y.toLowerCase()).includes(l.toLowerCase()));
  if (newLocs.length) (data.locations = [...lead.locations, ...newLocs]), filled.push(newLocs.join(", "));
  const newTypes = (x.propertyTypes ?? []).filter((t) => !lead.propertyTypes.includes(t));
  if (newTypes.length) (data.propertyTypes = [...lead.propertyTypes, ...newTypes]), filled.push(newTypes.join(", "));
  if (!filled.length) return null;
  await db.lead.update({ where: { id: lead.id }, data });
  await logActivity({ organizationId: org.id, leadId: lead.id, userId, type: "ai", title: `Auto-filled from ${source}: ${filled.join(" · ")}` });
  await rescore(lead.id);
  return filled;
}

/** A1 + A2 on every inbound WhatsApp/SMS. */
export async function onInboundMessage(org: Organization, lead: Lead, message: Message) {
  const s = getSettings(org).ml;
  try {
    const { intent, score } = await classifyIntent(org.id, message.body);
    await db.message.update({ where: { id: message.id }, data: { intent, intentScore: Math.round(score * 100) / 100 } });
    await applyExtraction(org, lead, message.body, "WhatsApp message");
    if (!s.intentActions || score < ACT_THRESHOLD || intent === "other") return { intent, score, acted: false };
    const first = lead.name.split(" ")[0];
    const soon = (h: number) => new Date(Date.now() + h * 3600_000);
    switch (intent) {
      case "wants_visit":
        await notifyLeadOwner(lead, `📅 ${lead.name} wants a site visit`, `“${message.body.slice(0, 120)}”`);
        await db.task.create({ data: { organizationId: org.id, leadId: lead.id, userId: lead.assignedToId, title: `Book a site visit for ${first}`, dueAt: soon(2) } });
        break;
      case "reschedule": {
        const visit = await db.siteVisit.findFirst({ where: { leadId: lead.id, status: "scheduled", scheduledAt: { gte: new Date() } }, orderBy: { scheduledAt: "asc" } });
        await notifyLeadOwner(lead, `🔁 ${lead.name} wants to reschedule`, visit ? `Visit on ${visit.scheduledAt.toISOString().slice(0, 10)}` : message.body.slice(0, 120));
        await db.task.create({ data: { organizationId: org.id, leadId: lead.id, userId: lead.assignedToId, title: `Reschedule ${first}'s visit`, dueAt: soon(2) } });
        break;
      }
      case "callback_request":
        await db.task.create({ data: { organizationId: org.id, leadId: lead.id, userId: lead.assignedToId, title: `Call back ${first} (asked on WhatsApp)`, dueAt: soon(1) } });
        await notifyLeadOwner(lead, `📞 ${lead.name} asked for a call back`, message.body.slice(0, 120));
        break;
      case "not_interested":
        await db.sequenceEnrollment.updateMany({ where: { leadId: lead.id, status: "active" }, data: { status: "stopped" } });
        await db.job.updateMany({ where: { organizationId: org.id, status: "PENDING", type: { in: ["ai_call", "sequence_step"] }, payload: { path: ["leadId"], equals: lead.id } }, data: { status: "CANCELLED" } });
        await notifyLeadOwner(lead, `🙅 ${lead.name} said they're not interested`, `Follow-ups paused. “${message.body.slice(0, 100)}”`);
        break;
      case "confirm": {
        const visit = await db.siteVisit.findFirst({ where: { leadId: lead.id, status: "scheduled", scheduledAt: { gte: new Date(), lte: soon(72) } }, orderBy: { scheduledAt: "asc" } });
        if (visit) await db.siteVisit.update({ where: { id: visit.id }, data: { noShowRisk: Math.min(visit.noShowRisk ?? 0.2, 0.1) } });
        break;
      }
      case "price_question":
        await db.lead.update({ where: { id: lead.id }, data: { tags: Array.from(new Set([...lead.tags, "asked-price"])) } });
        break;
    }
    await logActivity({ organizationId: org.id, leadId: lead.id, type: "ai", title: `Message understood: ${INTENT_LABEL[intent]} (${Math.round(score * 100)}%)` });
    return { intent, score, acted: true };
  } catch (e) {
    console.error("[ml] inbound automation failed", e);
    return null;
  }
}

/** A11 (spam learner) — runs synchronously at lead creation (microseconds). */
export async function learnedSpamCheck(org: Organization, l: Pick<Lead, "name" | "email" | "source" | "notes" | "phoneNormalized">) {
  if (!getSettings(org).ml.spamLearner) return null;
  try {
    return await spamProbability(org.id, l);
  } catch {
    return null;
  }
}

/** A6 + A4 for a freshly created lead (background job). */
export async function onNewLead(org: Organization, leadId: string) {
  const s = getSettings(org).ml;
  const lead = await db.lead.findUnique({ where: { id: leadId } });
  if (!lead || lead.isSpam) return;
  if (s.duplicateFinder) {
    const n = await findDuplicatesFor(lead);
    if (n) await notifyLeadOwner(lead, `👥 Possible duplicate: ${lead.name}`, "Looks like someone already in your CRM. Review on the lead page.");
  }
  if (s.autoExtract && lead.notes) await applyExtraction(org, lead, lead.notes, "enquiry form");
  if (s.winPredictor) await scoreWin(org.id, [lead.id]);
}

/** A9: score upcoming visits; risky ones get an extra confirmation message and a call task. */
export async function checkVisitRisks(org: Organization) {
  if (!getSettings(org).ml.noShowPredictor) return 0;
  const upcoming = await db.siteVisit.findMany({
    where: { organizationId: org.id, status: "scheduled", scheduledAt: { gte: new Date(), lte: new Date(Date.now() + 48 * 3600_000) } },
    include: { lead: true },
  });
  let flagged = 0;
  for (const v of upcoming) {
    const risk = await noShowRisk(v, org.timezone);
    const was = v.noShowRisk;
    await db.siteVisit.update({ where: { id: v.id }, data: { noShowRisk: Math.round(risk * 100) / 100 } });
    if (risk >= 0.5 && (was == null || was < 0.5)) {
      flagged++;
      await db.task.create({
        data: { organizationId: org.id, leadId: v.leadId, userId: v.agentId ?? v.lead.assignedToId, title: `Call ${v.lead.name.split(" ")[0]} to confirm tomorrow's visit (no-show risk ${Math.round(risk * 100)}%)`, dueAt: new Date(Date.now() + 3600_000) },
      });
      const { enqueue } = await import("../jobs");
      await enqueue(org.id, "visit_reminder", { visitId: v.id }, { dedupeKey: `visit_reminder_extra:${v.id}` });
    }
  }
  return flagged;
}

/** Nightly: retrain every per-agency model, then refresh predictions. Tiny models → seconds of CPU. */
export async function trainAll(org: Organization) {
  const started = Date.now();
  const r = {
    intent: await trainIntent(org.id),
    spam: await trainSpam(org.id),
    win: await trainWin(org.id),
    noshow: await trainNoShow(org.id),
    calltime: await trainCallTime(org.id, org.timezone),
    scored: 0,
    duplicates: 0,
    ms: 0,
  };
  const s = getSettings(org).ml;
  if (s.winPredictor) r.scored = await scoreWin(org.id);
  if (s.duplicateFinder) r.duplicates = await scanDuplicates(org.id);
  r.ms = Date.now() - started;
  return r;
}
