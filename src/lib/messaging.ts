import type { Channel, Lead, Organization } from "@prisma/client";
import { db } from "./db";
import { sendEmail } from "./providers/email";
import { ProviderNotConfigured, sendSms, sendWhatsapp } from "./providers/twilio";
import { logActivity, notifyLeadOwner } from "./activity";
import { enqueue } from "./jobs";
import { SecretsUnreadableError } from "./settings";

export type SendResult = { ok: boolean; skipped?: string; messageId?: string; error?: string; retrying?: boolean };

/** Attempts (after the first send) for a message that failed for a transient reason. */
export const RESEND_ATTEMPTS = 5;

/**
 * Transient = worth retrying later (provider outage, rate limit, network, SMTP 4xx).
 * Permanent = retrying will never help (bad number, unsubscribed, auth/config problems).
 */
export function isTransientSendError(e: unknown): boolean {
  if (e instanceof ProviderNotConfigured || e instanceof SecretsUnreadableError) return false;
  const err = e as { status?: number; code?: number | string; responseCode?: number };
  if (typeof err?.status === "number") {
    if (err.status === 429 || err.status >= 500) return true;
    if (err.status >= 400) return false; // Twilio 4xx: invalid number, unverified sender, auth...
  }
  if (typeof err?.responseCode === "number") return err.responseCode < 500; // SMTP: 4xx temporary, 5xx permanent
  if (typeof err?.code === "string" && /^(ECONN|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|ESOCKET|EPIPE|ECONNRESET|UND_ERR)/.test(err.code)) return true;
  return true; // unknown errors: retry a bounded number of times rather than drop the message
}

async function deliver(org: Organization, channel: Exclude<Channel, "VOICE">, to: string, body: string, subject?: string) {
  if (channel === "WHATSAPP") return sendWhatsapp(org, to, body);
  if (channel === "SMS") return sendSms(org, to, body);
  return sendEmail(org, to, subject ?? org.name, body);
}

async function markSent(org: Organization, lead: Lead, msg: { id: string; channel: Channel; subject: string | null; body: string; aiGenerated: boolean }, providerId: string, userId?: string | null) {
  await db.message.update({ where: { id: msg.id }, data: { status: "sent", providerId, error: null } });
  await db.lead.update({ where: { id: lead.id }, data: { lastContactedAt: new Date() } });
  await logActivity({
    organizationId: org.id,
    leadId: lead.id,
    userId,
    type: "message",
    title: `${msg.channel === "EMAIL" ? "Email" : msg.channel === "SMS" ? "SMS" : "WhatsApp"} sent${msg.aiGenerated ? " (AI)" : ""}`,
    body: msg.subject ? `${msg.subject}\n\n${msg.body}` : msg.body,
  });
}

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
  let providerId: string;
  try {
    providerId = await deliver(org, channel, to, body, opts.subject);
  } catch (e) {
    const error = (e instanceof Error ? e.message : String(e)).slice(0, 500);
    if (isTransientSendError(e)) {
      await db.message.update({ where: { id: msg.id }, data: { status: "retrying", error } });
      await enqueue(org.id, "resend_message", { messageId: msg.id, leadId: lead.id }, { delaySeconds: 120, dedupeKey: `resend:${msg.id}`, maxAttempts: RESEND_ATTEMPTS });
      console.warn(`[send] ${channel} message ${msg.id} (org ${org.id}) failed transiently, retry queued: ${error}`);
      return { ok: false, retrying: true, error, messageId: msg.id };
    }
    await db.message.update({
      where: { id: msg.id },
      data: { status: e instanceof ProviderNotConfigured ? "not_configured" : "failed", error },
    });
    return { ok: false, error, messageId: msg.id };
  }
  await markSent(org, lead, msg, providerId, opts.userId);
  return { ok: true, messageId: msg.id };
}

/**
 * Job handler: re-sends a message that failed transiently. Throws on failure so the job
 * queue retries with exponential backoff; consent is re-checked on every attempt.
 */
export async function resendMessage(organizationId: string, messageId: string) {
  const msg = await db.message.findFirst({ where: { id: messageId, organizationId }, include: { lead: true, organization: true } });
  if (!msg || msg.status !== "retrying" || !msg.lead) return;
  const lead = msg.lead;
  if (msg.channel === "VOICE" || !consentFor(lead, msg.channel)) {
    await db.message.update({ where: { id: msg.id }, data: { status: "cancelled", error: "consent withdrawn before retry" } });
    return;
  }
  try {
    const providerId = await deliver(msg.organization, msg.channel, msg.to ?? "", msg.body, msg.subject ?? undefined);
    await markSent(msg.organization, lead, msg, providerId);
  } catch (e) {
    const error = (e instanceof Error ? e.message : String(e)).slice(0, 500);
    if (!isTransientSendError(e)) {
      await db.message.update({ where: { id: msg.id }, data: { status: "failed", error } });
      return;
    }
    await db.message.update({ where: { id: msg.id }, data: { error } });
    throw e;
  }
}

/** Called when the resend job has used up its attempts. */
export async function giveUpMessage(organizationId: string, messageId: string, error: string) {
  const msg = await db.message.findFirst({ where: { id: messageId, organizationId }, include: { lead: true } });
  if (!msg || msg.status !== "retrying") return;
  await db.message.update({ where: { id: msg.id }, data: { status: "failed", error: error.slice(0, 500) } });
  if (msg.lead) await notifyLeadOwner(msg.lead, `⚠️ ${msg.channel === "EMAIL" ? "Email" : msg.channel === "SMS" ? "SMS" : "WhatsApp"} to ${msg.lead.name} could not be delivered`, `We retried ${RESEND_ATTEMPTS} times. Last error: ${error.slice(0, 200)}`);
}
