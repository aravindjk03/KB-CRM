import type { Channel, Lead, Organization } from "@prisma/client";
import { paymentReminders } from "./deals";
import { db } from "./db";
import { appUrl, getSettings, nextContactWindow } from "./settings";
import { fill, money } from "./format";
import { giveUpMessage, resendMessage, sendToLead } from "./messaging";
import { trackedLink } from "./tracking";
import { analyzeCall, placeAiCall } from "./voice";
import { enqueue } from "./queue";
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
import { audit } from "./audit";
import { scanDuplicates } from "./ml/dupes";
import { deleteRecordings } from "./erase";
import { formatWhen } from "./visits";
import { failImport, runImportSlice } from "./lead-import";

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
    await logActivity({ organizationId: org.id, leadId: lead.id, type: "system", title: "AI call skipped: connect Twilio in Settings, under Integrations" });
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

/**
 * New listing or price drop → notify every matching active lead (and revive cold ones).
 * Fans out one small `match_notify` job per lead, deduped per (property, lead, price), so a
 * re-run never re-messages anyone and a slow provider can't turn one job into a 10-minute blast.
 */
const matchProperty: Handler = async (p, orgId) => {
  const prop = await db.property.findFirst({ where: { id: String(p.propertyId), organizationId: orgId } });
  if (!prop || prop.status !== "AVAILABLE") return;
  const priceDrop = Boolean(p.priceDrop);
  const leads = await db.lead.findMany({
    where: { organizationId: orgId, isSpam: false, doNotContact: false, anonymizedAt: null, stage: { notIn: ["CLOSED_WON", "BOOKED"] } },
    take: 5000,
  });
  const known = new Map((await db.leadProperty.findMany({ where: { propertyId: prop.id } })).map((lp) => [lp.leadId, lp]));
  let queued = 0;
  for (const lead of leads) {
    const s = matchScore(lead, prop);
    if (s < 70) continue;
    const existing = known.get(lead.id);
    if (existing?.status === "rejected" || (existing?.status === "sent" && !priceDrop)) continue;
    await enqueue(orgId, "match_notify", { leadId: lead.id, propertyId: prop.id, priceDrop, score: s }, { dedupeKey: `match:${prop.id}:${lead.id}:${priceDrop ? prop.price : "new"}` });
    queued++;
  }
  if (queued) await logActivity({ organizationId: orgId, type: "system", title: `${prop.title}: sending to ${queued} matching leads${priceDrop ? " (price drop)" : ""}` });
};

const matchNotify: Handler = async (p, orgId) => {
  const { org, lead } = await load(orgId, p.leadId);
  const prop = await db.property.findFirst({ where: { id: String(p.propertyId), organizationId: orgId } });
  if (!lead || !prop || prop.status !== "AVAILABLE" || lead.doNotContact || lead.isSpam) return;
  const priceDrop = Boolean(p.priceDrop);
  const link = await trackedLink(org, { leadId: lead.id, propertyId: prop.id });
  const msg = priceDrop
    ? `Hi ${lead.name.split(" ")[0]}, good news! The price of ${prop.title} in ${prop.locality} just dropped to ${money(prop.price, org.currency)}${prop.previousPrice ? ` (was ${money(prop.previousPrice, org.currency)})` : ""}. Take a look: ${link}`
    : `Hi ${lead.name.split(" ")[0]}, a new ${prop.bedrooms ? `${prop.bedrooms}BHK ` : ""}${prop.propertyType} in ${prop.locality} just came in that matches what you're looking for — ${money(prop.price, org.currency)}. See it first: ${link}`;
  const r = await sendToLead(org, lead, "WHATSAPP", msg);
  if (!r.ok && !r.retrying) return; // no consent / no number: leave it unmarked so a later listing can still reach them
  await db.leadProperty.upsert({
    where: { leadId_propertyId: { leadId: lead.id, propertyId: prop.id } },
    create: { leadId: lead.id, propertyId: prop.id, matchScore: Number(p.score ?? 0), status: "sent" },
    update: { matchScore: Number(p.score ?? 0), status: "sent" },
  });
  if (lead.stage === "CLOSED_LOST") {
    await db.lead.updateMany({ where: { id: lead.id, stage: "CLOSED_LOST" }, data: { stage: "CONTACTED" } });
    await logActivity({ organizationId: orgId, leadId: lead.id, type: "ai", title: "Revived: matching property sent to a lost lead" });
  }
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
      } catch (e) {
        console.warn(`[ai] personalize failed for org ${orgId}, sending the template instead: ${e instanceof Error ? e.message : e}`);
      }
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
      title: `Today's plan: ${b.headline}`,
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
    const d = l.closedAt ?? l.updatedAt;
    const years = today.getFullYear() - d.getFullYear();
    if (years >= 1 && d.getMonth() === today.getMonth() && d.getDate() === today.getDate()) {
      const link = appUrl(`/r/${l.referralCode}`);
      await sendToLead(
        org,
        l,
        "WHATSAPP",
        `Hi ${l.name.split(" ")[0]}, happy ${years}-year home anniversary from ${org.name}! Thinking of upgrading, renting out, or know someone looking? Share your personal link and earn a reward: ${link}`,
      );
    }
  }
  const overdue = await db.lead.findMany({
    where: { organizationId: orgId, nextFollowUpAt: { lt: today }, stage: { notIn: ["CLOSED_WON", "CLOSED_LOST"] } },
    take: 200,
  });
  for (const l of overdue) await notifyLeadOwner(l, `Follow-up overdue: ${l.name}`);
};

const referralAsk: Handler = async (p, orgId) => {
  const { org, lead } = await load(orgId, p.leadId);
  if (!lead || lead.stage !== "CLOSED_WON") return;
  await sendToLead(
    org,
    lead,
    "WHATSAPP",
    `Hi ${lead.name.split(" ")[0]}, congratulations again on your new property! If a friend or family member is looking, share your personal link — you'll get a thank-you reward when they book: ${appUrl(`/r/${lead.referralCode}`)}`,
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
  const lead = await db.lead.findFirst({ where: { id: String(p.leadId), organizationId: orgId }, select: { id: true } });
  if (!lead) return;
  const seqs = await db.sequence.findMany({ where: { organizationId: orgId, active: true, trigger: String(p.trigger) } });
  for (const seq of seqs) {
    const enr = await db.sequenceEnrollment.upsert({
      where: { sequenceId_leadId: { sequenceId: seq.id, leadId: String(p.leadId) } },
      create: { sequenceId: seq.id, leadId: String(p.leadId) },
      update: {},
    });
    if (enr.stepIndex === 0 && enr.status === "active") {
      const steps = seq.steps as { delayMinutes: number }[];
      if (steps[0]) await enqueue(orgId, "sequence_step", { enrollmentId: enr.id, leadId: enr.leadId, stepIndex: 0 }, { delaySeconds: steps[0].delayMinutes * 60, dedupeKey: `seq:${enr.id}:0` });
    }
  }
};

type Step = { delayMinutes: number; channel: Channel; subject?: string; template: string; aiPersonalize?: boolean };

const sequenceStep: Handler = async (p, orgId) => {
  const enr = await db.sequenceEnrollment.findFirst({ where: { id: String(p.enrollmentId), sequence: { organizationId: orgId } }, include: { sequence: true, lead: true } });
  if (!enr || enr.status !== "active" || !enr.sequence.active) return;
  if (p.stepIndex !== undefined && Number(p.stepIndex) !== enr.stepIndex) return; // stale duplicate of an earlier step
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
    } catch (e) {
      console.warn(`[ai] personalize failed for org ${orgId}, sending the template instead: ${e instanceof Error ? e.message : e}`);
    }
  }
  // Advance first (at-most-once per step): a crash after sending must never re-send the same step.
  const next = enr.stepIndex + 1;
  const adv = await db.sequenceEnrollment.updateMany({ where: { id: enr.id, stepIndex: enr.stepIndex }, data: { stepIndex: next, status: steps[next] ? "active" : "completed" } });
  if (!adv.count) return; // another worker already ran this step
  if (steps[next]) await enqueue(orgId, "sequence_step", { enrollmentId: enr.id, leadId: lead.id, stepIndex: next }, { delaySeconds: steps[next].delayMinutes * 60, dedupeKey: `seq:${enr.id}:${next}` });
  if (step.channel === "VOICE") {
    try {
      await placeAiCall(org, lead);
    } catch (e) {
      // A failed call (plan limit, Twilio down) skips this step instead of stranding the whole sequence.
      await logActivity({ organizationId: orgId, leadId: lead.id, type: "system", title: "Sequence call step skipped", body: e instanceof Error ? e.message : String(e) });
    }
  } else await sendToLead(org, lead, step.channel, text, { subject: step.subject ? fill(step.subject, vars(org, lead)) : undefined, aiGenerated: step.aiPersonalize });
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
    await notifyLeadOwner(lead, `${lead.name} needs you on WhatsApp`, r.wantsVisit ? "They want to book a site visit." : "They asked for a human / are ready to talk.");
  }
};

export const JOB_HANDLERS: Record<string, Handler> = {
  welcome,
  ai_call: aiCall,
  missed_call_message: missedCallMessage,
  post_call_analysis: async (p, orgId) => {
    const call = await db.call.findFirst({ where: { id: String(p.callId), organizationId: orgId }, select: { id: true } });
    if (call) await analyzeCall(call.id);
  },
  resend_message: async (p, orgId) => {
    await resendMessage(orgId, String(p.messageId));
  },
  match_notify: matchNotify,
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
  webhook_delivery: async (p, orgId) => {
    await deliverWebhook(p as never, orgId);
  },
  login_alert: async (p, orgId) => {
    const ev = await db.loginEvent.findFirst({ where: { id: String(p.eventId), user: { organizationId: orgId } }, select: { id: true } });
    if (ev) await sendLoginAlert(ev.id);
  },
  ml_new_lead: async (p, orgId) => {
    await onNewLead(await db.organization.findUniqueOrThrow({ where: { id: orgId } }), String(p.leadId), p.bulk === true);
  },
  scan_duplicates: async (_p, orgId) => {
    if (getSettings(await db.organization.findUniqueOrThrow({ where: { id: orgId } })).ml.duplicateFinder) await scanDuplicates(orgId);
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
  payment_reminders: async (_p, orgId) => {
    await paymentReminders(orgId);
  },
  sso_domain_reminder: async (_p, orgId) => {
    const pending = await db.ssoDomain.findMany({ where: { organizationId: orgId, verifiedDomain: null, graceUntil: { not: null } } });
    if (!pending.length) return;
    const names = pending.map((d) => d.domain).join(", ");
    const until = new Date(Math.min(...pending.map((d) => d.graceUntil!.getTime())));
    const over = until < new Date();
    await notifyAdmins(
      orgId,
      over ? `Single sign-on is paused for ${names}` : `Verify ${names} to keep single sign-on working`,
      over
        ? "The domain was not verified in time. Staff can use their passwords. Add the DNS record shown in Settings to switch single sign-on back on."
        : `Add the DNS record shown in Settings before ${until.toDateString()}. After that, automatic accounts and required single sign-on pause until the domain is verified.`,
    );
  },
  delete_recordings: async (p, orgId) => deleteRecordings(orgId, p.callSids as string[]),
  lead_import: async (p, orgId) => runImportSlice(orgId, String(p.importId)),
};

/** Customer-facing work that must not fail silently: tell a human when a job gives up. */
const CUSTOMER_FACING: Record<string, string> = {
  welcome: "Welcome message",
  ai_call: "AI call",
  assistant_reply: "AI WhatsApp reply",
  missed_call_message: "Missed-call message",
  visit_reminder: "Site-visit reminder",
  visit_feedback: "Visit feedback request",
  post_call_analysis: "Call summary",
  match_notify: "Listing match message",
  sequence_step: "Nurture sequence step",
  webhook_delivery: "Webhook delivery",
};

async function notifyAdmins(orgId: string, title: string, body: string) {
  const admins = await db.user.findMany({ where: { organizationId: orgId, active: true, role: { in: ["OWNER", "ADMIN"] } }, select: { id: true } });
  await Promise.all(admins.map((a) => notify({ organizationId: orgId, userId: a.id, title, body, link: "/app/settings?tab=security" })));
}

export const JOB_FAILURE_HOOKS: Record<string, (p: Record<string, unknown>, orgId: string, error: string) => Promise<void>> = {
  resend_message: async (p, orgId, error) => giveUpMessage(orgId, String(p.messageId), error),
  lead_import: async (p, orgId) => failImport(orgId, String(p.importId)),
  delete_recordings: async (p, orgId, error) => {
    const n = (p.callSids as string[]).length;
    await audit(orgId, { type: "system", label: "recordings" }, "privacy.recordings_not_deleted", null, { calls: n, error: error.slice(0, 200) });
    await notifyAdmins(orgId, "Some call recordings could not be deleted in Twilio", `They belong to ${n} calls whose data was removed here. Retry the job in Settings, or delete them in your Twilio account.`);
  },
};
for (const [type, label] of Object.entries(CUSTOMER_FACING)) {
  JOB_FAILURE_HOOKS[type] = async (p, orgId, error) => {
    const short = error.slice(0, 200);
    if (p.leadId) {
      const lead = await db.lead.findFirst({ where: { id: String(p.leadId), organizationId: orgId }, select: { id: true, organizationId: true, assignedToId: true, name: true } });
      if (lead) {
        await notifyLeadOwner(lead, `${label} for ${lead.name} failed`, `It was retried and gave up. ${short}`);
        return;
      }
    }
    await notifyAdmins(orgId, `${label} failed`, `It was retried and gave up. ${short}`);
  };
}
