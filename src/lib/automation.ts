import type { Channel, Lead, Organization } from "@prisma/client";
import { db } from "./db";
import { appUrl, getSettings, nextContactWindow } from "./settings";
import { fill, money } from "./format";
import { sendToLead } from "./messaging";
import { trackedLink } from "./tracking";
import { analyzeCall, placeAiCall } from "./voice";
import { enqueue } from "./jobs";
import { matchScore } from "./matching";
import { logActivity, notify, notifyLeadOwner } from "./activity";
import { assistantReply, dailyBriefing, personalize } from "./ai-features";
import { aiConfigured } from "./ai";
import { deliverWebhook } from "./webhooks";
import { twilioConfigured } from "./providers/twilio";
import { templateFor } from "./locale";
import { sendLoginAlert } from "./login-alerts";
import { applyRetention } from "./privacy";
import { reencryptSecrets } from "./keys";
import { checkVisitRisks, onNewLead, trainAll } from "./ml/automate";
import { formatWhen } from "./visits";

type Handler = (payload: Record<string, unknown>, organizationId: string) => Promise<void>;

async function load(organizationId: string, leadId: unknown) {
  const [org, lead] = await Promise.all([
    db.organization.findUniqueOrThrow({ where: { id: organizationId } }),
    db.lead.findFirst({ where: { id: String(leadId), organizationId } }),
  ]);
  return { org, lead };
}

function vars(org: Organization, lead: Lead, extra: Record<string, string> = {}) {
  const s = getSettings(org);
  return { name: lead.name.split(" ")[0], agency: org.name, agentName: s.ai.agentName, ...extra };
}

/** Instant multi-channel welcome. */
const welcome: Handler = async (p, orgId) => {
  const { org, lead } = await load(orgId, p.leadId);
  if (!lead || lead.isSpam) return;
  const s = getSettings(org);
  const link = await trackedLink(org, { leadId: lead.id, kind: "listings" });
  const v = vars(org, lead, { link });
  if (s.automation.welcomeWhatsapp) await sendToLead(org, lead, "WHATSAPP", fill(templateFor(org, lead, "welcomeWhatsapp"), v));
  if (s.automation.welcomeSms) await sendToLead(org, lead, "SMS", fill(templateFor(org, lead, "welcomeSms"), v));
  if (s.automation.welcomeEmail && lead.email)
    await sendToLead(org, lead, "EMAIL", fill(s.templates.welcomeEmailBody, v), { subject: fill(s.templates.welcomeEmailSubject, v) });
};

const aiCall: Handler = async (p, orgId) => {
  const { org, lead } = await load(orgId, p.leadId);
  if (!lead) return;
  const window = nextContactWindow(org);
  if (window.getTime() - Date.now() > 60_000) {
    // Entered quiet hours since scheduling: push to next window
    await enqueue(org.id, "ai_call", p as never, { runAt: window });
    return;
  }
  if (!getSettings(org).automation.aiCallEnabled) return;
  if (!twilioConfigured(org)) {
    await logActivity({ organizationId: org.id, leadId: lead.id, type: "system", title: "AI call skipped: connect Twilio in Settings → Integrations" });
    return;
  }
  await placeAiCall(org, lead, Number(p.attempt ?? 1));
};

const missedCallMessage: Handler = async (p, orgId) => {
  const { org, lead } = await load(orgId, p.leadId);
  if (!lead) return;
  const link = await trackedLink(org, { leadId: lead.id, kind: "listings" });
  await sendToLead(org, lead, "WHATSAPP", fill(templateFor(org, lead, "missedCall"), vars(org, lead, { link })));
};

/** Finds best properties for a new lead and stores them as suggestions. */
const matchLead: Handler = async (p, orgId) => {
  const { lead } = await load(orgId, p.leadId);
  if (!lead) return;
  const props = await db.property.findMany({ where: { organizationId: orgId, status: "AVAILABLE" }, take: 500 });
  const top = props
    .map((x) => ({ x, s: matchScore(lead, x) }))
    .filter((m) => m.s >= 60)
    .sort((a, b) => b.s - a.s)
    .slice(0, 5);
  for (const m of top) {
    await db.leadProperty.upsert({
      where: { leadId_propertyId: { leadId: lead.id, propertyId: m.x.id } },
      create: { leadId: lead.id, propertyId: m.x.id, matchScore: m.s },
      update: { matchScore: m.s },
    });
  }
};

/** New listing or price drop → notify every matching active lead (and revive cold ones). */
const matchProperty: Handler = async (p, orgId) => {
  const org = await db.organization.findUniqueOrThrow({ where: { id: orgId } });
  const prop = await db.property.findFirst({ where: { id: String(p.propertyId), organizationId: orgId } });
  if (!prop || prop.status !== "AVAILABLE") return;
  const priceDrop = Boolean(p.priceDrop);
  const leads = await db.lead.findMany({
    where: { organizationId: orgId, isSpam: false, doNotContact: false, stage: { notIn: ["CLOSED_WON", "BOOKED"] } },
    take: 5000,
  });
  let sent = 0;
  const known = new Map((await db.leadProperty.findMany({ where: { propertyId: prop.id } })).map((lp) => [lp.leadId, lp]));
  for (const lead of leads) {
    const s = matchScore(lead, prop);
    if (s < 70) continue;
    const existing = known.get(lead.id);
    if (existing?.status === "rejected" || (existing?.status === "sent" && !priceDrop)) continue;
    await db.leadProperty.upsert({
      where: { leadId_propertyId: { leadId: lead.id, propertyId: prop.id } },
      create: { leadId: lead.id, propertyId: prop.id, matchScore: s, status: "sent" },
      update: { matchScore: s, status: "sent" },
    });
    const link = await trackedLink(org, { leadId: lead.id, propertyId: prop.id });
    const msg = priceDrop
      ? `Hi ${lead.name.split(" ")[0]}, good news! The price of ${prop.title} in ${prop.locality} just dropped to ${money(prop.price, org.currency)}${prop.previousPrice ? ` (was ${money(prop.previousPrice, org.currency)})` : ""}. Take a look: ${link}`
      : `Hi ${lead.name.split(" ")[0]}, a new ${prop.bedrooms ? `${prop.bedrooms}BHK ` : ""}${prop.propertyType} in ${prop.locality} just came in that matches what you're looking for — ${money(prop.price, org.currency)}. See it first: ${link}`;
    const r = await sendToLead(org, lead, "WHATSAPP", msg);
    if (r.ok) {
      sent++;
      if (lead.stage === "CLOSED_LOST") {
        await db.lead.update({ where: { id: lead.id }, data: { stage: "CONTACTED" } });
        await logActivity({ organizationId: orgId, leadId: lead.id, type: "ai", title: "Revived: matching property sent to a lost lead" });
      }
    }
  }
  if (sent) await logActivity({ organizationId: orgId, type: "system", title: `${prop.title}: sent to ${sent} matching leads${priceDrop ? " (price drop)" : ""}` });
};

/** Daily: re-engage cold/lost leads that have new matching inventory. */
const reviveLeads: Handler = async (_p, orgId) => {
  const org = await db.organization.findUniqueOrThrow({ where: { id: orgId } });
  const days = getSettings(org).automation.reviveAfterDays;
  const cutoff = new Date(Date.now() - days * 86400_000);
  const cold = await db.lead.findMany({
    where: {
      organizationId: orgId,
      isSpam: false,
      doNotContact: false,
      stage: { in: ["CLOSED_LOST", "NEW", "CONTACTED", "QUALIFIED"] },
      OR: [{ lastContactedAt: { lt: cutoff } }, { lastContactedAt: null, createdAt: { lt: cutoff } }],
    },
    take: 200,
  });
  const fresh = await db.property.findMany({ where: { organizationId: orgId, status: "AVAILABLE", updatedAt: { gte: cutoff } } });
  for (const lead of cold) {
    const best = fresh.map((x) => ({ x, s: matchScore(lead, x) })).sort((a, b) => b.s - a.s)[0];
    if (!best || best.s < 70) continue;
    const link = await trackedLink(org, { leadId: lead.id, propertyId: best.x.id });
    let text = `Hi ${lead.name.split(" ")[0]}, it's ${org.name} again. Still looking for a home${lead.locations[0] ? ` in ${lead.locations[0]}` : ""}? We have something new that fits: ${best.x.title}, ${money(best.x.price, org.currency)}. ${link}`;
    if (aiConfigured(org)) {
      try {
        text = await personalize(org, lead, text, "WhatsApp");
      } catch {}
    }
    const r = await sendToLead(org, lead, "WHATSAPP", text, { aiGenerated: true });
    if (r.ok) await logActivity({ organizationId: orgId, leadId: lead.id, type: "ai", title: "Old-lead revival message sent" });
  }
};

/** Daily AI briefing for each agent, delivered as an in-app notification. */
const dailyBriefings: Handler = async (_p, orgId) => {
  const org = await db.organization.findUniqueOrThrow({ where: { id: orgId } });
  if (!aiConfigured(org)) return;
  const agents = await db.user.findMany({ where: { organizationId: orgId, active: true } });
  for (const a of agents) {
    const b = await dailyBriefing(org, a);
    if (!b.priorities.length) continue;
    await notify({
      organizationId: orgId,
      userId: a.id,
      title: `☀️ Today's plan: ${b.headline}`,
      body: b.priorities.map((x, i) => `${i + 1}. ${x.name}: ${x.action}`).join("\n"),
      link: "/app",
    });
  }
};

/** Lifecycle: anniversaries of past buyers (referral/resale), overdue follow-ups. */
const lifecycleTriggers: Handler = async (_p, orgId) => {
  const org = await db.organization.findUniqueOrThrow({ where: { id: orgId } });
  const today = new Date();
  const won = await db.lead.findMany({ where: { organizationId: orgId, stage: "CLOSED_WON", doNotContact: false } });
  for (const l of won) {
    const d = l.updatedAt;
    const years = today.getFullYear() - d.getFullYear();
    if (years >= 1 && d.getMonth() === today.getMonth() && d.getDate() === today.getDate()) {
      const link = appUrl(`/r/${l.referralCode}`);
      await sendToLead(
        org,
        l,
        "WHATSAPP",
        `Hi ${l.name.split(" ")[0]}, happy ${years}-year home anniversary from ${org.name}! 🎉 Thinking of upgrading, renting out, or know someone looking? Share your personal link and earn a reward: ${link}`,
      );
    }
  }
  const overdue = await db.lead.findMany({
    where: { organizationId: orgId, nextFollowUpAt: { lt: today }, stage: { notIn: ["CLOSED_WON", "CLOSED_LOST"] } },
    take: 200,
  });
  for (const l of overdue) await notifyLeadOwner(l, `⏰ Follow-up overdue: ${l.name}`);
};

const referralAsk: Handler = async (p, orgId) => {
  const { org, lead } = await load(orgId, p.leadId);
  if (!lead || lead.stage !== "CLOSED_WON") return;
  await sendToLead(
    org,
    lead,
    "WHATSAPP",
    `Hi ${lead.name.split(" ")[0]}, congratulations again on your new property! 🏡 If a friend or family member is looking, share your personal link — you'll get a thank-you reward when they book: ${appUrl(`/r/${lead.referralCode}`)}`,
  );
};

const visitReminder: Handler = async (p, orgId) => {
  const v = await db.siteVisit.findFirst({ where: { id: String(p.visitId), organizationId: orgId }, include: { lead: true, property: true, organization: true } });
  if (!v || v.status !== "scheduled") return;
  const org = v.organization;
  await sendToLead(
    org,
    v.lead,
    "WHATSAPP",
    fill(templateFor(org, v.lead, "visitReminder"), {
      name: v.lead.name,
      property: v.property?.title ?? "your property",
      time: formatWhen(v.scheduledAt, org.timezone),
      address: v.property ? `${v.property.address ?? v.property.locality}, ${v.property.city}` : "shared by your consultant",
    }),
  );
};

const visitFeedback: Handler = async (p, orgId) => {
  const v = await db.siteVisit.findFirst({ where: { id: String(p.visitId), organizationId: orgId }, include: { lead: true, property: true, organization: true } });
  if (!v || v.status === "cancelled" || v.feedback) return;
  const org = v.organization;
  await sendToLead(
    org,
    v.lead,
    "WHATSAPP",
    fill(templateFor(org, v.lead, "visitFeedback"), {
      name: v.lead.name.split(" ")[0],
      property: v.property?.title ?? "the property",
      link: appUrl(`/v/${v.id}`),
    }),
  );
};

/** Enrols a lead into all active sequences for a trigger. */
const enrollSequences: Handler = async (p, orgId) => {
  const seqs = await db.sequence.findMany({ where: { organizationId: orgId, active: true, trigger: String(p.trigger) } });
  for (const seq of seqs) {
    const enr = await db.sequenceEnrollment.upsert({
      where: { sequenceId_leadId: { sequenceId: seq.id, leadId: String(p.leadId) } },
      create: { sequenceId: seq.id, leadId: String(p.leadId) },
      update: {},
    });
    if (enr.stepIndex === 0 && enr.status === "active") {
      const steps = seq.steps as { delayMinutes: number }[];
      if (steps[0]) await enqueue(orgId, "sequence_step", { enrollmentId: enr.id, leadId: enr.leadId }, { delaySeconds: steps[0].delayMinutes * 60, dedupeKey: `seq:${enr.id}:0` });
    }
  }
};

type Step = { delayMinutes: number; channel: Channel; subject?: string; template: string; aiPersonalize?: boolean };

const sequenceStep: Handler = async (p, orgId) => {
  const enr = await db.sequenceEnrollment.findUnique({ where: { id: String(p.enrollmentId) }, include: { sequence: true, lead: true } });
  if (!enr || enr.status !== "active" || !enr.sequence.active) return;
  const org = await db.organization.findUniqueOrThrow({ where: { id: orgId } });
  const lead = enr.lead;
  // Stop nurturing once the lead progresses (except for "lost" win-back sequences)
  if (enr.sequence.trigger !== "lost" && ["VISIT_SCHEDULED", "VISITED", "NEGOTIATION", "BOOKED", "CLOSED_WON", "CLOSED_LOST"].includes(lead.stage)) {
    await db.sequenceEnrollment.update({ where: { id: enr.id }, data: { status: "stopped" } });
    return;
  }
  const steps = enr.sequence.steps as Step[];
  const step = steps[enr.stepIndex];
  if (!step) {
    await db.sequenceEnrollment.update({ where: { id: enr.id }, data: { status: "completed" } });
    return;
  }
  const window = nextContactWindow(org);
  if (window.getTime() - Date.now() > 60_000) {
    await enqueue(orgId, "sequence_step", p as never, { runAt: window });
    return;
  }
  const link = await trackedLink(org, { leadId: lead.id, kind: "listings" });
  let text = fill(step.template, vars(org, lead, { link }));
  if (step.aiPersonalize && aiConfigured(org)) {
    try {
      text = await personalize(org, lead, text, step.channel);
    } catch {}
  }
  if (step.channel === "VOICE") await placeAiCall(org, lead);
  else await sendToLead(org, lead, step.channel, text, { subject: step.subject ? fill(step.subject, vars(org, lead)) : undefined, aiGenerated: step.aiPersonalize });
  const next = enr.stepIndex + 1;
  await db.sequenceEnrollment.update({ where: { id: enr.id }, data: { stepIndex: next, status: steps[next] ? "active" : "completed" } });
  if (steps[next]) await enqueue(orgId, "sequence_step", { enrollmentId: enr.id, leadId: lead.id }, { delaySeconds: steps[next].delayMinutes * 60, dedupeKey: `seq:${enr.id}:${next}` });
};

/** AI WhatsApp/SMS auto-reply (runs async so the Twilio webhook returns instantly). */
const assistant: Handler = async (p, orgId) => {
  const { org, lead } = await load(orgId, p.leadId);
  if (!lead || !aiConfigured(org)) return;
  // Skip if a human replied in the last 30 minutes (agent has taken over)
  const human = await db.message.findFirst({
    where: { leadId: lead.id, direction: "OUTBOUND", aiGenerated: false, createdAt: { gte: new Date(Date.now() - 30 * 60_000) }, status: "sent" },
  });
  if (human && !p.force) return;
  const r = await assistantReply(org, lead, String(p.text));
  await sendToLead(org, lead, p.channel === "SMS" ? "SMS" : "WHATSAPP", r.text, { aiGenerated: true });
  if (r.handoff || r.wantsVisit) {
    await notifyLeadOwner(lead, `💬 ${lead.name} needs you on WhatsApp`, r.wantsVisit ? "They want to book a site visit." : "They asked for a human / are ready to talk.");
  }
};

export const JOB_HANDLERS: Record<string, Handler> = {
  welcome,
  ai_call: aiCall,
  missed_call_message: missedCallMessage,
  post_call_analysis: async (p) => {
    await analyzeCall(String(p.callId));
  },
  match_lead: matchLead,
  match_property: matchProperty,
  revive_leads: reviveLeads,
  daily_briefings: dailyBriefings,
  lifecycle_triggers: lifecycleTriggers,
  referral_ask: referralAsk,
  visit_reminder: visitReminder,
  visit_feedback: visitFeedback,
  enroll_sequences: enrollSequences,
  sequence_step: sequenceStep,
  assistant_reply: assistant,
  webhook_delivery: async (p) => {
    await deliverWebhook(p as never);
  },
  login_alert: async (p) => {
    await sendLoginAlert(String(p.eventId));
  },
  ml_new_lead: async (p, orgId) => {
    await onNewLead(await db.organization.findUniqueOrThrow({ where: { id: orgId } }), String(p.leadId));
  },
  train_models: async (_p, orgId) => {
    const r = await trainAll(await db.organization.findUniqueOrThrow({ where: { id: orgId } }));
    console.log(`[ml] trained org ${orgId} in ${r.ms}ms`, JSON.stringify(r));
  },
  visit_risk: async (_p, orgId) => {
    await checkVisitRisks(await db.organization.findUniqueOrThrow({ where: { id: orgId } }));
  },
  retention: async (_p, orgId) => {
    await applyRetention(await db.organization.findUniqueOrThrow({ where: { id: orgId } }));
  },
  reencrypt_secrets: async (_p, orgId) => {
    await reencryptSecrets(orgId);
  },
};
