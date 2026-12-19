import type { Lead, Organization } from "@prisma/client";
import { db } from "./db";
import { logActivity, notifyLeadOwner } from "./activity";
import { enqueue } from "./jobs";
import { getSettings } from "./settings";
import { emitEvent } from "./webhooks";
import { sendToLead } from "./messaging";
import { rescore } from "./leads";

export function formatWhen(d: Date, tz: string) {
  return new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: tz }).format(d);
}

export async function scheduleVisit(
  org: Organization,
  lead: Lead,
  opts: { scheduledAt: Date; propertyId?: string | null; agentId?: string | null; source?: string; userId?: string | null },
) {
  const property = opts.propertyId ? await db.property.findFirst({ where: { id: opts.propertyId, organizationId: org.id } }) : null;
  const visit = await db.siteVisit.create({
    data: {
      organizationId: org.id,
      leadId: lead.id,
      propertyId: property?.id ?? null,
      agentId: opts.agentId ?? lead.assignedToId,
      scheduledAt: opts.scheduledAt,
    },
  });
  if (["NEW", "CONTACTED", "QUALIFIED"].includes(lead.stage)) {
    await db.lead.update({ where: { id: lead.id }, data: { stage: "VISIT_SCHEDULED" } });
  }
  const when = formatWhen(opts.scheduledAt, org.timezone);
  await logActivity({
    organizationId: org.id,
    leadId: lead.id,
    userId: opts.userId,
    type: "visit",
    title: `Site visit booked for ${when}${opts.source === "ai_call" ? " (by AI agent)" : ""}`,
    body: property ? property.title : undefined,
  });
  await notifyLeadOwner(lead, `📅 Visit booked: ${lead.name}`, `${when}${property ? ` · ${property.title}` : ""}`);
  await sendToLead(
    org,
    lead,
    "WHATSAPP",
    `Your site visit is confirmed for ${when}${property ? ` at ${property.title}, ${property.locality}` : ""}. ${org.name} will see you there! Reply R to reschedule.`,
  );
  const s = getSettings(org).automation;
  const reminderAt = new Date(opts.scheduledAt.getTime() - s.visitReminderHours * 3600_000);
  if (reminderAt > new Date()) await enqueue(org.id, "visit_reminder", { visitId: visit.id }, { runAt: reminderAt, dedupeKey: `visit_reminder:${visit.id}` });
  await enqueue(org.id, "visit_feedback", { visitId: visit.id }, {
    runAt: new Date(opts.scheduledAt.getTime() + s.visitFeedbackHours * 3600_000),
    dedupeKey: `visit_feedback:${visit.id}`,
  });
  await rescore(lead.id);
  if (getSettings(org).ml.noShowPredictor) {
    const { noShowRisk } = await import("./ml/noshow");
    const risk = await noShowRisk({ ...visit, lead }, org.timezone).catch(() => null);
    if (risk !== null) await db.siteVisit.update({ where: { id: visit.id }, data: { noShowRisk: Math.round(risk * 100) / 100 } });
  }
  await emitEvent(org.id, "visit.scheduled", { visitId: visit.id, leadId: lead.id, propertyId: property?.id ?? null, scheduledAt: opts.scheduledAt });
  return visit;
}
