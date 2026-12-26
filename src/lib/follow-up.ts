/**
 * What will really happen after a public enquiry, for the confirmation shown to the customer.
 *
 * Worked out from the agency's set-up and what was typed into the form, never from whether we already know this
 * person: a different answer for existing customers would reveal who they are. (They get no automatic welcome,
 * which is why the wording also covers people who are already in touch.) Only a coarse answer leaves the server,
 * no provider or channel names.
 */
import type { Organization } from "@prisma/client";
import { checkLimit } from "./billing";
import { HttpError } from "./errors";
import type { LeadInput } from "./leads";
import { countryCodeFor, normalizePhone } from "./phone";
import { emailConfigured } from "./providers/email";
import { twilioConfigured } from "./providers/twilio";
import { getChannels, getSecrets, getSettings, nextContactWindow, SecretsUnreadableError } from "./settings";

export type FollowUp = { next: "message_and_call" | "message" | "call"; when: "soon" | "later" } | { next: "person" };

const SOON_MS = 10 * 60_000;

export async function followUpFor(org: Organization, input: Pick<LeadInput, "phone" | "email" | "consent">, now = new Date()): Promise<FollowUp> {
  const person: FollowUp = { next: "person" };
  if (input.consent !== true) return person; // nothing is ever sent without consent
  const s = getSettings(org).automation;
  const hasPhone = normalizePhone(input.phone, countryCodeFor(org)) !== null;
  let message: boolean, call: boolean;
  try {
    const secrets = getSecrets(org);
    const twilio = Boolean(secrets.twilioAccountSid && secrets.twilioAuthToken);
    message =
      (hasPhone && twilio && s.welcomeWhatsapp && Boolean(getChannels(org).whatsapp)) ||
      (hasPhone && twilio && s.welcomeSms && Boolean(getChannels(org).phone)) ||
      (Boolean(input.email) && s.welcomeEmail && emailConfigured(org));
    call = hasPhone && s.aiCallEnabled && twilioConfigured(org);
  } catch (e) {
    if (e instanceof SecretsUnreadableError) return person;
    throw e;
  }
  if (!message && !call) return person;
  if (await overLimit(org, "leads")) return person; // saved, but not automated
  if (call && (await overLimit(org, "aiCalls"))) call = false;
  if (!message && !call) return person;
  const starts = Math.max(nextContactWindow(org, now).getTime(), call ? now.getTime() + s.aiCallDelaySeconds * 1000 : 0);
  return { next: message && call ? "message_and_call" : message ? "message" : "call", when: starts - now.getTime() <= SOON_MS ? "soon" : "later" };
}

async function overLimit(org: Organization, kind: "leads" | "aiCalls") {
  try {
    await checkLimit(org, kind);
    return false;
  } catch (e) {
    if (e instanceof HttpError && e.status === 402) return true;
    throw e;
  }
}
