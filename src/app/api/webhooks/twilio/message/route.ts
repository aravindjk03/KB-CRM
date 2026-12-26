import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { formParams, validTwilioRequest } from "@/lib/providers/twilio";
import { routeInbound, sharedNumberOrgIds } from "@/lib/inbound";
import { normalizePhone } from "@/lib/phone";
import { createLead } from "@/lib/leads";
import { enqueue } from "@/lib/queue";
import { appUrl, getSettings } from "@/lib/settings";
import { logActivity, notifyLeadOwner } from "@/lib/activity";
import { emitEvent } from "@/lib/webhooks";
import { onInboundMessage } from "@/lib/ml/automate";
import { safely } from "@/lib/api";

const EMPTY = '<?xml version="1.0" encoding="UTF-8"?><Response></Response>';
const reply = () => new Response(EMPTY, { headers: { "Content-Type": "text/xml" } });

/** Inbound WhatsApp + SMS. Configure as the messaging webhook on your Twilio number / WhatsApp sender. */
export const POST = safely(async (req: Request) => {
  const params = await formParams(req);
  const isWa = (params.From || "").startsWith("whatsapp:");
  const route = await routeInbound(params.To || "", params.From || "");
  const org = route?.org ?? null;
  if (!org || !validTwilioRequest(org, req.headers.get("x-twilio-signature"), appUrl("/api/webhooks/twilio/message"), params)) {
    return new Response("forbidden", { status: 403 });
  }
  const from = normalizePhone((params.From || "").replace(/^whatsapp:/, ""));
  const text = (params.Body || "").trim();
  if (!from) return reply();

  // Twilio retries webhooks: a MessageSid we've already stored is acknowledged and ignored.
  if (params.MessageSid && (await db.message.findFirst({ where: { organizationId: org.id, providerId: params.MessageSid }, select: { id: true } }))) return reply();

  // Compliance keywords are handled FIRST, before anything that could fail, and always recorded.
  const isStop = /^(stop|stopall|unsubscribe|optout|opt out|cancel|end|quit)$/i.test(text);
  const isStart = /^(start|unstop)$/i.test(text);
  if (isStop || isStart) {
    // On the shared platform number the carrier-level opt-out covers every agency sending from it.
    const orgIds = route?.shared ? await sharedNumberOrgIds() : [org.id];
    const data = isStop
      ? { consentWhatsapp: false, consentSms: false, doNotContact: true }
      : { consentWhatsapp: true, consentSms: true, doNotContact: false };
    const affected = await db.lead.findMany({ where: { organizationId: { in: orgIds }, phoneNormalized: from }, select: { id: true, organizationId: true } });
    await db.lead.updateMany({ where: { id: { in: affected.map((l) => l.id) } }, data });
    for (const l of affected) {
      await logActivity({ organizationId: l.organizationId, leadId: l.id, type: "system", title: isStop ? "Opted out via STOP keyword" : "Opted back in via START keyword" });
    }
    return reply();
  }

  let lead = await db.lead.findFirst({ where: { organizationId: org.id, phoneNormalized: from }, orderBy: { createdAt: "asc" } });
  if (!lead) {
    // They messaged us first: replying on the same channel is allowed; other channels stay opted out.
    lead = (
      await createLead(org, { name: params.ProfileName || "WhatsApp contact", phone: from, source: isWa ? "whatsapp" : "sms", notes: text }, { skipAutomation: true, consent: isWa ? { whatsapp: true } : { sms: true } })
    ).lead;
  }
  let message;
  try {
    message = await db.message.create({
      data: { organizationId: org.id, leadId: lead.id, channel: isWa ? "WHATSAPP" : "SMS", direction: "INBOUND", from, body: text || "(media)", status: "received", providerId: params.MessageSid },
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return reply(); // concurrent retry won
    throw e;
  }
  await db.lead.update({ where: { id: lead.id }, data: { heatScore: { increment: 1 } } });
  await emitEvent(org.id, "message.received", { leadId: lead.id, channel: isWa ? "whatsapp" : "sms", body: text });

  // Offline intent model (A1) + requirement extraction (A2): no tokens, sub-millisecond
  if (text && !/^[1-5]$/.test(text)) await onInboundMessage(org, lead, message);
  // Visit feedback reply (a single 1-5 digit after a recent visit)
  if (/^[1-5]$/.test(text)) {
    const visit = await db.siteVisit.findFirst({ where: { leadId: lead.id, scheduledAt: { lte: new Date() }, rating: null }, orderBy: { scheduledAt: "desc" } });
    if (visit) {
      await db.siteVisit.update({ where: { id: visit.id }, data: { rating: Number(text), status: visit.status === "scheduled" ? "completed" : visit.status } });
      await logActivity({ organizationId: org.id, leadId: lead.id, type: "visit", title: `Visit rated ${text}/5 by lead` });
      if (Number(text) >= 4) await notifyLeadOwner(lead, `${lead.name} rated the visit ${text}/5`, "Great moment to discuss next steps.");
    }
  }
  if (getSettings(org).automation.whatsappAutoReply && !lead.doNotContact) {
    await enqueue(org.id, "assistant_reply", { leadId: lead.id, text, channel: isWa ? "WHATSAPP" : "SMS" });
  } else {
    await notifyLeadOwner(lead, `New message from ${lead.name}`, text.slice(0, 140));
  }
  return reply();
});
