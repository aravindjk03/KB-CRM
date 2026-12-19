import { db } from "@/lib/db";
import { formParams, validTwilioRequest } from "@/lib/providers/twilio";
import { orgForNumber } from "@/lib/inbound";
import { normalizePhone } from "@/lib/phone";
import { createLead } from "@/lib/leads";
import { enqueue } from "@/lib/jobs";
import { appUrl, getSettings } from "@/lib/settings";
import { logActivity, notifyLeadOwner } from "@/lib/activity";
import { emitEvent } from "@/lib/webhooks";
import { onInboundMessage } from "@/lib/ml/automate";

const EMPTY = '<?xml version="1.0" encoding="UTF-8"?><Response></Response>';
const reply = () => new Response(EMPTY, { headers: { "Content-Type": "text/xml" } });

/** Inbound WhatsApp + SMS. Configure as the messaging webhook on your Twilio number / WhatsApp sender. */
export async function POST(req: Request) {
  const params = await formParams(req);
  const isWa = (params.From || "").startsWith("whatsapp:");
  const org = await orgForNumber(params.To || "", params.From || "");
  if (!org || !validTwilioRequest(org, req.headers.get("x-twilio-signature"), appUrl("/api/webhooks/twilio/message"), params)) {
    return new Response("forbidden", { status: 403 });
  }
  const from = normalizePhone((params.From || "").replace(/^whatsapp:/, ""));
  const text = (params.Body || "").trim();
  if (!from) return reply();

  let lead = await db.lead.findFirst({ where: { organizationId: org.id, phoneNormalized: from }, orderBy: { createdAt: "asc" } });
  if (!lead) {
    lead = (await createLead(org, { name: params.ProfileName || "WhatsApp contact", phone: from, source: isWa ? "whatsapp" : "sms", notes: text }, { skipAutomation: true })).lead;
  }
  const message = await db.message.create({
    data: { organizationId: org.id, leadId: lead.id, channel: isWa ? "WHATSAPP" : "SMS", direction: "INBOUND", from, body: text || "(media)", status: "received", providerId: params.MessageSid },
  });
  await db.lead.update({ where: { id: lead.id }, data: { heatScore: { increment: 1 } } });
  await emitEvent(org.id, "message.received", { leadId: lead.id, channel: isWa ? "whatsapp" : "sms", body: text });

  // Compliance keywords
  if (/^(stop|unsubscribe|optout|opt out)$/i.test(text)) {
    await db.lead.update({ where: { id: lead.id }, data: { consentWhatsapp: false, consentSms: false, doNotContact: true } });
    await logActivity({ organizationId: org.id, leadId: lead.id, type: "system", title: "Opted out via STOP keyword" });
    return reply();
  }
  if (/^(start|unstop)$/i.test(text)) {
    await db.lead.update({ where: { id: lead.id }, data: { consentWhatsapp: true, consentSms: true, doNotContact: false } });
    return reply();
  }
  // Offline intent model (A1) + requirement extraction (A2): no tokens, sub-millisecond
  if (text && !/^[1-5]$/.test(text)) await onInboundMessage(org, lead, message);

  // Visit feedback reply (a single 1-5 digit after a recent visit)
  if (/^[1-5]$/.test(text)) {
    const visit = await db.siteVisit.findFirst({ where: { leadId: lead.id, scheduledAt: { lte: new Date() }, rating: null }, orderBy: { scheduledAt: "desc" } });
    if (visit) {
      await db.siteVisit.update({ where: { id: visit.id }, data: { rating: Number(text), status: visit.status === "scheduled" ? "completed" : visit.status } });
      await logActivity({ organizationId: org.id, leadId: lead.id, type: "visit", title: `Visit rated ${text}/5 by lead` });
      if (Number(text) >= 4) await notifyLeadOwner(lead, `⭐ ${lead.name} rated the visit ${text}/5`, "Great moment to discuss next steps.");
    }
  }
  if (getSettings(org).automation.whatsappAutoReply && !lead.doNotContact) {
    await enqueue(org.id, "assistant_reply", { leadId: lead.id, text, channel: isWa ? "WHATSAPP" : "SMS" });
  } else {
    await notifyLeadOwner(lead, `💬 New message from ${lead.name}`, text.slice(0, 140));
  }
  return reply();
}
