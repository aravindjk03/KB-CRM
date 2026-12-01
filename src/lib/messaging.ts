import type { Channel, Lead, Organization } from "@prisma/client";
import { db } from "./db";
import { sendEmail } from "./providers/email";
import { ProviderNotConfigured, sendSms, sendWhatsapp } from "./providers/twilio";
import { logActivity } from "./activity";

export type SendResult = { ok: boolean; skipped?: string; messageId?: string; error?: string };

function consentFor(lead: Lead, channel: Channel): boolean {
  if (lead.doNotContact || lead.isSpam) return false;
  if (channel === "WHATSAPP") return lead.consentWhatsapp;
  if (channel === "SMS") return lead.consentSms;
  if (channel === "EMAIL") return lead.consentEmail;
  return lead.consentCall;
}

/**
 * Sends a message on a channel, honouring consent, logging it to the lead timeline.
 * Never throws for provider problems; returns a result instead so automations keep going.
 */
export async function sendToLead(
  org: Organization,
  lead: Lead,
  channel: Exclude<Channel, "VOICE">,
  body: string,
  opts: { subject?: string; aiGenerated?: boolean; userId?: string | null } = {},
): Promise<SendResult> {
  if (!consentFor(lead, channel)) return { ok: false, skipped: "no consent" };
  const to = channel === "EMAIL" ? lead.email : lead.phoneNormalized;
  if (!to) return { ok: false, skipped: `no ${channel === "EMAIL" ? "email" : "phone"}` };

  const msg = await db.message.create({
    data: {
      organizationId: org.id,
      leadId: lead.id,
      channel,
      direction: "OUTBOUND",
      to,
      subject: opts.subject,
      body,
      aiGenerated: opts.aiGenerated ?? false,
    },
  });
  try {
    let providerId: string;
    if (channel === "WHATSAPP") providerId = await sendWhatsapp(org, to, body);
    else if (channel === "SMS") providerId = await sendSms(org, to, body);
    else providerId = await sendEmail(org, to, opts.subject ?? org.name, body);
    await db.message.update({ where: { id: msg.id }, data: { status: "sent", providerId } });
    await db.lead.update({ where: { id: lead.id }, data: { lastContactedAt: new Date() } });
    await logActivity({
      organizationId: org.id,
      leadId: lead.id,
      userId: opts.userId,
      type: "message",
      title: `${channel === "EMAIL" ? "Email" : channel === "SMS" ? "SMS" : "WhatsApp"} sent${opts.aiGenerated ? " (AI)" : ""}`,
      body: opts.subject ? `${opts.subject}\n\n${body}` : body,
    });
    return { ok: true, messageId: msg.id };
  } catch (e) {
    const error = e instanceof Error ? e.message : String(e);
    await db.message.update({
      where: { id: msg.id },
      data: { status: e instanceof ProviderNotConfigured ? "not_configured" : "failed", error },
    });
    return { ok: false, error, messageId: msg.id };
  }
}
