import twilio from "twilio";
import type { Organization } from "@prisma/client";
import { getChannels, getSecrets } from "../settings";

export class ProviderNotConfigured extends Error {}

export function twilioClient(org: Pick<Organization, "secrets">) {
  const { twilioAccountSid, twilioAuthToken } = getSecrets(org);
  if (!twilioAccountSid || !twilioAuthToken) throw new ProviderNotConfigured("Twilio is not configured");
  return twilio(twilioAccountSid, twilioAuthToken);
}

export function twilioConfigured(org: Pick<Organization, "secrets" | "settings">) {
  const s = getSecrets(org);
  return Boolean(s.twilioAccountSid && s.twilioAuthToken && getChannels(org).phone);
}

export async function sendSms(org: Organization, to: string, body: string) {
  const from = getChannels(org).phone;
  if (!from) throw new ProviderNotConfigured("No SMS sender number configured");
  const msg = await twilioClient(org).messages.create({ to, from, body });
  return msg.sid;
}

export async function sendWhatsapp(org: Organization, to: string, body: string) {
  const from = getChannels(org).whatsapp;
  if (!from) throw new ProviderNotConfigured("No WhatsApp sender configured");
  const msg = await twilioClient(org).messages.create({
    to: `whatsapp:${to}`,
    from: from.startsWith("whatsapp:") ? from : `whatsapp:${from}`,
    body,
  });
  return msg.sid;
}

export async function startCall(
  org: Organization,
  to: string,
  urls: { twiml: string; status: string; recording: string },
  record: boolean,
) {
  const from = getChannels(org).phone;
  if (!from) throw new ProviderNotConfigured("No calling number configured");
  const call = await twilioClient(org).calls.create({
    to,
    from,
    url: urls.twiml,
    method: "POST",
    statusCallback: urls.status,
    statusCallbackMethod: "POST",
    statusCallbackEvent: ["initiated", "ringing", "answered", "completed"],
    ...(record ? { record: true, recordingStatusCallback: urls.recording, recordingStatusCallbackMethod: "POST" } : {}),
    machineDetection: "Enable",
    timeout: 25,
  });
  return call.sid;
}

/**
 * TWILIO_SKIP_SIGNATURE is for local testing only: it is honoured only while APP_URL points at
 * this machine, so a production deploy (public https APP_URL) can never run with forgeable webhooks.
 */
export function skipSignatureAllowed() {
  if (process.env.TWILIO_SKIP_SIGNATURE !== "true") return false;
  const local = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/.test(process.env.APP_URL ?? "");
  if (!local) console.error("[security] TWILIO_SKIP_SIGNATURE=true ignored: APP_URL is not a local address");
  return local;
}

/** Verifies the X-Twilio-Signature header. Skipped only when TWILIO_SKIP_SIGNATURE=true (local testing). */
export function validTwilioRequest(
  org: Pick<Organization, "secrets">,
  signature: string | null,
  url: string,
  params: Record<string, string>,
): boolean {
  if (skipSignatureAllowed()) return true;
  let token: string | undefined;
  try {
    token = getSecrets(org).twilioAuthToken;
  } catch {
    return false; // secrets unreadable: we can't verify, so we don't trust
  }
  if (!token || !signature) return false;
  return twilio.validateRequest(token, signature, url, params);
}

export async function formParams(req: Request): Promise<Record<string, string>> {
  const form = await req.formData();
  const out: Record<string, string> = {};
  form.forEach((v, k) => {
    if (typeof v === "string") out[k] = v;
  });
  return out;
}

export function twiml() {
  return new twilio.twiml.VoiceResponse();
}

export function xml(body: string) {
  return new Response(body, { headers: { "Content-Type": "text/xml" } });
}
