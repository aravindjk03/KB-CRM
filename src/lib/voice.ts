import { z } from "zod";
import type { Call, Lead, Organization, Prisma, Property } from "@prisma/client";
import { db } from "./db";
import { aiJSON, AI_VOICE_MODEL } from "./ai";
import { startCall, twiml } from "./providers/twilio";
import { appUrl, getChannels, getSettings, nextContactWindow } from "./settings";
import { logActivity, notifyLeadOwner } from "./activity";
import { enqueue } from "./jobs";
import { matchScore } from "./matching";
import { money } from "./format";
import { checkLimit } from "./billing";
import { emitEvent } from "./webhooks";
import { rescore } from "./leads";
import { scheduleVisit } from "./visits";
import { LANGUAGE_NAME, leadLang, phrase, speechFor } from "./locale";
import { bestCallTime } from "./ml/calltime";

type Turn = { role: "assistant" | "lead"; text: string; at: string };

const MAX_TURNS = 14;

function urls(callId: string) {
  return {
    twiml: appUrl(`/api/webhooks/twilio/voice/${callId}?step=start`),
    status: appUrl(`/api/webhooks/twilio/voice/${callId}/status`),
    recording: appUrl(`/api/webhooks/twilio/voice/${callId}/recording`),
  };
}

/** Outbound AI qualification call. */
export async function placeAiCall(org: Organization, lead: Lead, attempt = 1) {
  if (!lead.phoneNormalized || lead.doNotContact || !lead.consentCall || lead.isSpam) return null;
  if (["CLOSED_WON", "CLOSED_LOST", "BOOKED"].includes(lead.stage)) return null;
  await checkLimit(org, "aiCalls");
  const call = await db.call.create({
    data: { organizationId: org.id, leadId: lead.id, direction: "OUTBOUND", mode: "ai", attempt, status: "initiating" },
  });
  try {
    const sid = await startCall(org, lead.phoneNormalized, urls(call.id));
    await db.call.update({ where: { id: call.id }, data: { providerSid: sid, status: "queued" } });
    await logActivity({ organizationId: org.id, leadId: lead.id, type: "call", title: `AI call started (attempt ${attempt})` });
  } catch (e) {
    await db.call.update({ where: { id: call.id }, data: { status: "failed", outcome: "error", summary: String(e) } });
    throw e;
  }
  return call;
}

/** Click-to-call: rings the agent first, then connects them to the lead (recorded). */
export async function placeBridgeCall(org: Organization, agent: { id: string; phone: string | null; name: string }, lead: Lead) {
  if (!agent.phone) throw new Error("Add your phone number in Settings → Team to use click-to-call");
  if (!lead.phoneNormalized) throw new Error("Lead has no phone number");
  const call = await db.call.create({
    data: { organizationId: org.id, leadId: lead.id, direction: "OUTBOUND", mode: "agent_bridge", status: "initiating" },
  });
  const u = urls(call.id);
  const sid = await startCall(org, agent.phone, { ...u, twiml: appUrl(`/api/webhooks/twilio/voice/${call.id}?step=bridge`) });
  await db.call.update({ where: { id: call.id }, data: { providerSid: sid, status: "queued" } });
  await logActivity({ organizationId: org.id, leadId: lead.id, userId: agent.id, type: "call", title: `${agent.name} calling via click-to-call` });
  return call;
}

/** Inbound call on the agency number: the AI agent answers, creating the lead if new. */
export async function createInboundCall(org: Organization, lead: Lead, providerSid: string) {
  return db.call.upsert({
    where: { providerSid },
    create: { organizationId: org.id, leadId: lead.id, direction: "INBOUND", mode: "ai", providerSid, status: "in-progress" },
    update: {},
  });
}

async function inventoryFor(org: Organization, lead: Lead): Promise<Property[]> {
  const props = await db.property.findMany({
    where: { organizationId: org.id, status: "AVAILABLE" },
    orderBy: { updatedAt: "desc" },
    take: 200,
  });
  const interested = await db.leadProperty.findMany({ where: { leadId: lead.id }, select: { propertyId: true } });
  const ids = new Set(interested.map((i) => i.propertyId));
  return props
    .map((p) => ({ p, s: ids.has(p.id) ? 200 : matchScore(lead, p) }))
    .sort((a, b) => b.s - a.s)
    .slice(0, 6)
    .map((x) => x.p);
}

function describeProperty(p: Property, currency: string) {
  return `[${p.id}] ${p.title} — ${p.bedrooms ? `${p.bedrooms}BHK ` : ""}${p.propertyType} in ${p.locality}, ${p.city}; ${money(p.price, currency)}${p.listingType === "RENT" ? "/month" : ""}${p.areaSqft ? `, ${p.areaSqft} sqft` : ""}${p.amenities.length ? `; amenities: ${p.amenities.slice(0, 6).join(", ")}` : ""}`;
}

function leadProfile(lead: Lead) {
  return JSON.stringify({
    name: lead.name,
    intent: lead.intent,
    budgetMin: lead.budgetMin,
    budgetMax: lead.budgetMax,
    locations: lead.locations,
    propertyTypes: lead.propertyTypes,
    bedrooms: lead.bedrooms,
    timeline: lead.timeline,
    needsLoan: lead.needsLoan,
    source: lead.source,
  });
}

const TurnSchema = z.object({
  reply: z.string().describe("What to say next. 1-2 short spoken sentences, no markdown, no emojis."),
  action: z.enum(["continue", "book_visit", "transfer", "end"]),
  interestLevel: z.enum(["hot", "warm", "cold", "unknown"]),
  visitAt: z.string().nullable().describe("ISO 8601 datetime with timezone offset, only when action=book_visit"),
  propertyId: z.string().nullable().describe("Property id from inventory for the visit, if known"),
  extracted: z.object({
    intent: z.enum(["buy", "rent", "sell", "invest"]).nullable(),
    budgetMin: z.number().int().nullable(),
    budgetMax: z.number().int().nullable(),
    locations: z.array(z.string()).nullable(),
    propertyTypes: z.array(z.string()).nullable(),
    bedrooms: z.number().int().nullable(),
    timeline: z.string().nullable(),
    needsLoan: z.boolean().nullable(),
    language: z.string().nullable(),
    optOut: z.boolean().describe("true if they asked not to be called/contacted again"),
  }),
});

function nowInTz(tz: string) {
  return new Intl.DateTimeFormat("en-GB", { dateStyle: "full", timeStyle: "short", timeZone: tz }).format(new Date());
}

async function decideTurn(org: Organization, lead: Lead, transcript: Turn[], inbound: boolean) {
  const s = getSettings(org);
  const inventory = await inventoryFor(org, lead);
  const system = `You are ${s.ai.agentName}, ${s.ai.persona} You work for ${org.name}, a real-estate agency, and you are on a live phone call ${inbound ? "that the caller placed to the agency" : "with someone who just enquired"}.

Goals, in order:
1. Confirm it's a good time; if not, ask when to call back and end.
2. Understand their needs: buy/rent/invest, preferred locations, budget, property type and bedrooms, timeline, whether they need a home loan.
3. Suggest at most 2 relevant properties from INVENTORY (never invent listings, prices or availability).
4. Book a site visit: agree a specific day and time, then set action=book_visit with visitAt.
5. If they are clearly ready to buy now, ask for a human, or have questions you can't answer, set action=transfer.
6. If they are not interested or ask not to be called, apologise briefly, set optOut if they asked, and set action=end.

Rules: speak naturally, 1-2 sentences per turn, one question at a time. Speak in ${LANGUAGE_NAME[leadLang(lead)]} (the caller's preferred language) and switch if they switch (English, Hindi and Tamil are supported). Write Hindi in Devanagari and Tamil in Tamil script. Speak prices in words a person would say. Never collect payment or ID details on the call. Current local time: ${nowInTz(org.timezone)} (timezone ${org.timezone}). Business hours for visits: 10:00-19:00.

INVENTORY:
${inventory.map((p) => describeProperty(p, org.currency)).join("\n") || "(no listings loaded — focus on understanding needs and booking a consultation)"}

KNOWN LEAD PROFILE: ${leadProfile(lead)}`;
  const convo = transcript.map((t) => `${t.role === "assistant" ? "AGENT" : "CALLER"}: ${t.text}`).join("\n");
  return aiJSON(org, {
    system,
    prompt: `Call so far:\n${convo}\n\nDecide the next agent turn. Fill "extracted" with anything learned so far (null when unknown).`,
    schema: TurnSchema,
    effort: "low",
    model: AI_VOICE_MODEL,
    maxTokens: 4000,
  });
}

function gather(resp: ReturnType<typeof twiml>, callId: string, s: { callLanguage: string; voice: string }, say: string, silent = 0) {
  const g = resp.gather({
    input: ["speech"],
    action: appUrl(`/api/webhooks/twilio/voice/${callId}?step=turn&silent=${silent}`),
    method: "POST",
    speechTimeout: "auto",
    language: s.callLanguage as never,
    actionOnEmptyResult: true,
  });
  g.say({ voice: s.voice as never, language: s.callLanguage as never }, say);
}

async function appendTranscript(call: Call, turns: Turn[], extra: Prisma.CallUpdateInput = {}) {
  const prev = (call.transcript as Turn[]) ?? [];
  return db.call.update({ where: { id: call.id }, data: { transcript: [...prev, ...turns], ...extra } });
}

/** Builds the TwiML for each step of the call. */
export async function voiceStep(callId: string, step: string, params: Record<string, string>): Promise<string> {
  const call = await db.call.findUnique({ where: { id: callId }, include: { lead: true, organization: true } });
  const resp = twiml();
  if (!call || !call.lead) {
    resp.hangup();
    return resp.toString();
  }
  const org = call.organization;
  const lead = call.lead;
  const s = getSettings(org);
  const sp = speechFor(org, lead);
  const say = (text: string) => resp.say({ voice: sp.voice as never, language: sp.callLanguage as never }, text);
  const vars = { first: lead.name.split(" ")[0], agent: s.ai.agentName, agency: org.name };

  if (step === "bridge") {
    say(`Connecting you to ${lead.name}.`);
    const dial = resp.dial({ callerId: getChannels(org).phone, record: "record-from-answer-dual" });
    dial.number(lead.phoneNormalized!);
    return resp.toString();
  }

  if (step === "start") {
    if (params.AnsweredBy && params.AnsweredBy.startsWith("machine")) {
      say(phrase(lead, "voicemail", vars));
      resp.hangup();
      await db.call.update({ where: { id: call.id }, data: { outcome: "voicemail" } });
      return resp.toString();
    }
    const greeting = phrase(lead, call.direction === "INBOUND" ? "inbound" : "outbound", vars);
    await appendTranscript(call, [{ role: "assistant", text: greeting, at: new Date().toISOString() }], { status: "in-progress" });
    gather(resp, call.id, sp, greeting);
    return resp.toString();
  }

  // step === "turn"
  const speech = (params.SpeechResult || "").trim();
  const transcript = ((call.transcript as Turn[]) ?? []).concat(
    speech ? [{ role: "lead", text: speech, at: new Date().toISOString() }] : [],
  );
  if (!speech) {
    const silent = Number(params.__silent || 0);
    if (silent >= 2) {
      say("Sorry, I can't hear you clearly. We'll message you on WhatsApp instead. Goodbye!");
      resp.hangup();
      return resp.toString();
    }
    gather(resp, call.id, sp, phrase(lead, "noHear", vars), silent + 1);
    return resp.toString();
  }

  const turnsSoFar = transcript.filter((t) => t.role === "lead").length;
  let decision: z.infer<typeof TurnSchema>;
  try {
    decision = await decideTurn(org, lead, transcript, call.direction === "INBOUND");
  } catch (e) {
    console.error("voice AI error", e);
    decision = {
      reply: "Thank you! Let me have one of our consultants call you back shortly.",
      action: "transfer",
      interestLevel: "unknown",
      visitAt: null,
      propertyId: null,
      extracted: { intent: null, budgetMin: null, budgetMax: null, locations: null, propertyTypes: null, bedrooms: null, timeline: null, needsLoan: null, language: null, optOut: false },
    };
  }
  if (turnsSoFar >= MAX_TURNS && decision.action === "continue") decision.action = "transfer";

  await applyExtracted(lead, decision.extracted);
  const updatedCall = await appendTranscript(call, [
    { role: "lead", text: speech, at: new Date().toISOString() },
    { role: "assistant", text: decision.reply, at: new Date().toISOString() },
  ]);

  if (decision.action === "book_visit" && decision.visitAt) {
    const when = new Date(decision.visitAt);
    if (!isNaN(when.getTime()) && when > new Date()) {
      await scheduleVisit(org, lead, { scheduledAt: when, propertyId: decision.propertyId, source: "ai_call" });
      await db.call.update({ where: { id: call.id }, data: { outcome: "visit_booked" } });
      say(decision.reply);
      say(phrase(lead, "booked", vars));
      resp.hangup();
      return resp.toString();
    }
  }

  if (decision.action === "transfer" || (decision.interestLevel === "hot" && s.automation.hotLeadTransfer && turnsSoFar >= 3)) {
    const agent = lead.assignedToId ? await db.user.findUnique({ where: { id: lead.assignedToId } }) : null;
    say(decision.action === "transfer" ? decision.reply : `${decision.reply} ${phrase(lead, "transfer", vars)}`);
    if (agent?.phone) {
      await db.call.update({ where: { id: updatedCall.id }, data: { outcome: "transferred" } });
      await notifyLeadOwner(lead, `🔥 Hot lead on the line: ${lead.name}`, "AI is transferring the call to you now.");
      const dial = resp.dial({ callerId: getChannels(org).phone, timeout: 20 });
      dial.number(agent.phone);
      say("Sorry, our consultant is busy right now. They will call you back within the hour. Thank you!");
    } else {
      await db.call.update({ where: { id: updatedCall.id }, data: { outcome: "callback" } });
      await db.task.create({
        data: { organizationId: org.id, leadId: lead.id, userId: lead.assignedToId, title: `Call back ${lead.name} (requested on AI call)`, dueAt: new Date(Date.now() + 3600_000) },
      });
      say(phrase(lead, "callback", vars));
    }
    resp.hangup();
    return resp.toString();
  }

  if (decision.action === "end") {
    if (decision.extracted.optOut) {
      await db.lead.update({ where: { id: lead.id }, data: { consentCall: false } });
      await logActivity({ organizationId: org.id, leadId: lead.id, type: "system", title: "Lead asked not to be called (opt-out recorded)" });
    }
    await db.call.update({ where: { id: call.id }, data: { outcome: decision.extracted.optOut ? "not_interested" : "callback" } });
    say(decision.reply);
    resp.hangup();
    return resp.toString();
  }

  gather(resp, call.id, sp, decision.reply);
  return resp.toString();
}

async function applyExtracted(lead: Lead, x: z.infer<typeof TurnSchema>["extracted"]) {
  const data: Prisma.LeadUpdateInput = {};
  if (x.intent) data.intent = x.intent;
  if (x.budgetMin) data.budgetMin = x.budgetMin;
  if (x.budgetMax) data.budgetMax = x.budgetMax;
  if (x.locations?.length) data.locations = Array.from(new Set([...lead.locations, ...x.locations]));
  if (x.propertyTypes?.length) data.propertyTypes = Array.from(new Set([...lead.propertyTypes, ...x.propertyTypes]));
  if (x.bedrooms) data.bedrooms = x.bedrooms;
  if (x.timeline) data.timeline = x.timeline;
  if (x.needsLoan != null) data.needsLoan = x.needsLoan;
  if (x.language) data.language = x.language;
  if (Object.keys(data).length) await db.lead.update({ where: { id: lead.id }, data });
}

const FAILED_STATUSES = ["no-answer", "busy", "failed", "canceled"];

export async function handleCallStatus(callId: string, params: Record<string, string>) {
  const call = await db.call.findUnique({ where: { id: callId }, include: { organization: true, lead: true } });
  if (!call) return;
  const status = params.CallStatus || call.status;
  const done = status === "completed" || FAILED_STATUSES.includes(status);
  await db.call.update({
    where: { id: call.id },
    data: {
      status,
      providerSid: call.providerSid ?? params.CallSid,
      durationSec: params.CallDuration ? Number(params.CallDuration) : call.durationSec,
      endedAt: done ? new Date() : call.endedAt,
      outcome: FAILED_STATUSES.includes(status) ? "no_answer" : call.outcome,
    },
  });
  if (!done || !call.lead) return;
  const org = call.organization;
  const lead = call.lead;
  await db.lead.update({ where: { id: lead.id }, data: { lastContactedAt: new Date() } });

  const unanswered = FAILED_STATUSES.includes(status) || call.outcome === "voicemail";
  if (unanswered && call.mode === "ai") {
    await logActivity({ organizationId: org.id, leadId: lead.id, type: "call", title: `AI call not answered (${status}), attempt ${call.attempt}` });
    const retry = getSettings(org).automation.retryMinutes[call.attempt - 1];
    if (call.attempt === 1) await enqueue(org.id, "missed_call_message", { leadId: lead.id });
    if (retry != null) {
      let at = nextContactWindow(org, new Date(Date.now() + retry * 60_000));
      if (getSettings(org).ml.bestCallTime) {
        const { quietHoursStart: qs, quietHoursEnd: qe } = getSettings(org).automation;
        const allowed = (h: number) => (qs > qe ? h < qs && h >= qe : h < qs || h >= qe);
        at = await bestCallTime(org.id, org.timezone, at, allowed);
      }
      await enqueue(org.id, "ai_call", { leadId: lead.id, attempt: call.attempt + 1 }, { runAt: at, dedupeKey: `ai_call:${lead.id}:${call.attempt + 1}` });
    } else {
      await enqueue(org.id, "enroll_sequences", { leadId: lead.id, trigger: "no_answer" });
    }
    return;
  }
  if (status === "completed") {
    if (lead.stage === "NEW") await db.lead.update({ where: { id: lead.id }, data: { stage: "CONTACTED" } });
    await enqueue(org.id, "post_call_analysis", { callId: call.id }, { delaySeconds: 20 });
  }
}

export async function handleRecording(callId: string, params: Record<string, string>) {
  if (!params.RecordingUrl) return;
  await db.call.update({ where: { id: callId }, data: { recordingUrl: `${params.RecordingUrl}.mp3` } });
}

const AnalysisSchema = z.object({
  summary: z.string().describe("3-5 sentence summary for the agent"),
  sentiment: z.enum(["positive", "neutral", "negative"]),
  objections: z.array(z.string()).describe("short labels e.g. 'price too high', 'location far'"),
  outcome: z.enum(["qualified", "visit_booked", "transferred", "callback", "not_interested", "no_conversation"]),
  scoreAdjustment: z.number().int().describe("-20 to +25 adjustment to the lead score based on buying intent"),
  nextAction: z.string().describe("one concrete next step for the agent"),
  followUpInHours: z.number().int().nullable(),
  agentCoaching: z.string().nullable().describe("for human agent calls: one tip to improve; null for AI calls"),
});

/** Post-call AI: summary, sentiment, objections, score update, follow-up task. */
export async function analyzeCall(callId: string) {
  const call = await db.call.findUnique({ where: { id: callId }, include: { organization: true, lead: true } });
  if (!call || !call.lead) return;
  const transcript = (call.transcript as Turn[]) ?? [];
  if (transcript.filter((t) => t.role === "lead").length === 0) {
    await db.call.update({ where: { id: call.id }, data: { summary: call.summary ?? "No conversation captured.", outcome: call.outcome ?? "no_conversation" } });
    return;
  }
  const org = call.organization;
  const lead = call.lead;
  const a = await aiJSON(org, {
    system: "You analyse real-estate sales calls for a CRM. Be factual and concise; only use what is in the transcript.",
    prompt: `Lead profile: ${leadProfile(lead)}\nCall mode: ${call.mode}\n\nTranscript:\n${transcript.map((t) => `${t.role === "assistant" ? "AGENT" : "CALLER"}: ${t.text}`).join("\n")}`,
    schema: AnalysisSchema,
    effort: "low",
  });
  const adj = Math.max(-20, Math.min(25, a.scoreAdjustment));
  await db.call.update({
    where: { id: call.id },
    data: { summary: a.summary, sentiment: a.sentiment, objections: a.objections, outcome: call.outcome ?? a.outcome, extracted: a as unknown as Prisma.InputJsonValue },
  });
  await db.lead.update({
    where: { id: lead.id },
    data: {
      tags: [...lead.tags.filter((t) => !t.startsWith("ai:")), `ai:${adj >= 0 ? "+" : ""}${adj}`],
      stage: lead.stage === "NEW" || lead.stage === "CONTACTED" ? (a.outcome === "qualified" ? "QUALIFIED" : lead.stage) : lead.stage,
      nextFollowUpAt: a.followUpInHours ? new Date(Date.now() + a.followUpInHours * 3600_000) : lead.nextFollowUpAt,
    },
  });
  await rescore(lead.id);
  await logActivity({
    organizationId: org.id,
    leadId: lead.id,
    type: "ai",
    title: `Call summary (${a.sentiment})`,
    body: `${a.summary}\n\nObjections: ${a.objections.join(", ") || "none"}\nNext: ${a.nextAction}${a.agentCoaching ? `\nCoaching: ${a.agentCoaching}` : ""}`,
  });
  if (a.followUpInHours) {
    await db.task.create({
      data: {
        organizationId: org.id,
        leadId: lead.id,
        userId: lead.assignedToId,
        title: a.nextAction,
        dueAt: new Date(Date.now() + a.followUpInHours * 3600_000),
      },
    });
  }
  const fresh = await db.lead.findUnique({ where: { id: lead.id } });
  if (fresh && fresh.score >= getSettings(org).automation.hotScoreThreshold) {
    await notifyLeadOwner(fresh, `🔥 Hot lead: ${fresh.name} (score ${fresh.score})`, a.nextAction);
  }
  await emitEvent(org.id, "call.completed", { callId: call.id, leadId: lead.id, summary: a.summary, sentiment: a.sentiment, outcome: a.outcome });
}
