import type { Organization } from "@prisma/client";
import { db } from "./db";
import { currentKeyVersion, decrypt, encrypt } from "./crypto";

export type OrgSettings = {
  automation: {
    welcomeWhatsapp: boolean;
    welcomeSms: boolean;
    welcomeEmail: boolean;
    aiCallEnabled: boolean;
    aiCallDelaySeconds: number;
    retryMinutes: number[]; // retry schedule when the AI call is not answered
    quietHoursStart: number; // 0-23, local org time: no calls/messages after this
    quietHoursEnd: number; // no calls/messages before this
    hotLeadTransfer: boolean;
    hotScoreThreshold: number;
    intentAlertOpens: number; // tracked-link opens that trigger a "call now" alert
    reviveAfterDays: number;
    whatsappAutoReply: boolean;
    visitReminderHours: number;
    visitFeedbackHours: number;
  };
  ai: {
    agentName: string;
    persona: string;
    callLanguage: string; // BCP-47 for speech recognition, e.g. en-IN, hi-IN, en-US
    voice: string; // Twilio <Say> voice
    languages: string[];
  };
  templates: {
    welcomeWhatsapp: string;
    welcomeSms: string;
    welcomeEmailSubject: string;
    welcomeEmailBody: string;
    missedCall: string;
    visitReminder: string;
    visitFeedback: string;
  };
  routing: {
    strategy: "round_robin" | "area_match";
  };
  retention: {
    lostLeadAnonymizeDays: number; // anonymise lost leads after N days of inactivity (0 = never)
    spamDeleteDays: number;
    callRecordingDays: number; // delete recordings + transcripts
    messageDays: number; // redact message bodies
    legalHoldYears: number; // booked/won deals are kept this long before personal data can be removed
  };
  ml: {
    intentActions: boolean; // A1: act on inbound message intent
    autoExtract: boolean; // A2: fill budget/BHK/area from messages & notes
    winPredictor: boolean; // A4
    bestCallTime: boolean; // A5
    duplicateFinder: boolean; // A6
    noShowPredictor: boolean; // A9
    spamLearner: boolean; // A11
  };
  channels: {
    // Phone numbers are not secrets; stored in plain settings so inbound webhooks can resolve the tenant.
    twilioPhoneNumber?: string;
    twilioWhatsappNumber?: string;
    emailFrom?: string;
  };
};

export const DEFAULT_SETTINGS: OrgSettings = {
  automation: {
    welcomeWhatsapp: true,
    welcomeSms: false,
    welcomeEmail: true,
    aiCallEnabled: true,
    aiCallDelaySeconds: 60,
    retryMinutes: [15, 120, 1440],
    quietHoursStart: 21,
    quietHoursEnd: 9,
    hotLeadTransfer: true,
    hotScoreThreshold: 75,
    intentAlertOpens: 3,
    reviveAfterDays: 60,
    whatsappAutoReply: true,
    visitReminderHours: 3,
    visitFeedbackHours: 2,
  },
  ai: {
    agentName: "Maya",
    persona:
      "a warm, professional property consultant. Speak briefly and naturally, one question at a time. Never invent prices or availability.",
    callLanguage: "en-IN",
    voice: "Polly.Raveena",
    languages: ["English"],
  },
  templates: {
    welcomeWhatsapp:
      "Hi {{name}} 👋 Thanks for your interest in {{agency}}! I'm {{agentName}}, your property assistant. Our consultant will call you shortly. Meanwhile, browse handpicked homes here: {{link}}",
    welcomeSms: "Hi {{name}}, thanks for contacting {{agency}}. We'll call you shortly. {{link}}",
    welcomeEmailSubject: "Welcome to {{agency}} — your property search starts here",
    welcomeEmailBody:
      "Hi {{name}},\n\nThank you for reaching out to {{agency}}. A consultant will call you within minutes to understand what you're looking for.\n\nBrowse our current listings: {{link}}\n\nWarm regards,\n{{agency}}",
    missedCall:
      "Hi {{name}}, we just tried calling you from {{agency}} about your property enquiry. Reply with a good time to talk, or tap to see options: {{link}}",
    visitReminder:
      "Reminder: your site visit for {{property}} is at {{time}}. Location: {{address}}. Reply C to confirm or R to reschedule.",
    visitFeedback:
      "Hi {{name}}, thanks for visiting {{property}} today! How did you like it? Reply with a rating 1-5 or share your thoughts: {{link}}",
  },
  routing: { strategy: "area_match" },
  retention: { lostLeadAnonymizeDays: 730, spamDeleteDays: 30, callRecordingDays: 365, messageDays: 1095, legalHoldYears: 8 },
  ml: { intentActions: true, autoExtract: true, winPredictor: true, bestCallTime: true, duplicateFinder: true, noShowPredictor: true, spamLearner: true },
  channels: {},
};

export type OrgSecrets = {
  twilioAccountSid?: string;
  twilioAuthToken?: string;
  anthropicApiKey?: string;
  smtpUrl?: string;
  facebookPageToken?: string;
  facebookVerifyToken?: string;
  oidcClientSecret?: string;
};

export const SECRET_KEYS: (keyof OrgSecrets)[] = [
  "twilioAccountSid",
  "twilioAuthToken",
  "anthropicApiKey",
  "smtpUrl",
  "facebookPageToken",
  "facebookVerifyToken",
  "oidcClientSecret",
];

type DeepPartial<T> = { [K in keyof T]?: T[K] extends object ? (T[K] extends unknown[] ? T[K] : DeepPartial<T[K]>) : T[K] };

function merge<T extends object>(base: T, over: DeepPartial<T> | undefined): T {
  if (!over) return base;
  const out: Record<string, unknown> = { ...(base as unknown as Record<string, unknown>) };
  for (const [k, v] of Object.entries(over)) {
    const b = (base as unknown as Record<string, unknown>)[k];
    if (v && typeof v === "object" && !Array.isArray(v) && b && typeof b === "object" && !Array.isArray(b)) {
      out[k] = merge(b as object, v as DeepPartial<object>);
    } else if (v !== undefined) {
      out[k] = v;
    }
  }
  return out as T;
}

export function getSettings(org: Pick<Organization, "settings">): OrgSettings {
  return merge(DEFAULT_SETTINGS, (org.settings ?? {}) as DeepPartial<OrgSettings>);
}

/** Tenant secrets, falling back to platform-level env vars (SaaS mode: the platform supplies them). */
export function getSecrets(org: Pick<Organization, "secrets">): OrgSecrets {
  let own: OrgSecrets = {};
  if (org.secrets) {
    try {
      own = JSON.parse(decrypt(org.secrets));
    } catch {
      own = {};
    }
  }
  return {
    twilioAccountSid: own.twilioAccountSid || process.env.TWILIO_ACCOUNT_SID,
    twilioAuthToken: own.twilioAuthToken || process.env.TWILIO_AUTH_TOKEN,
    anthropicApiKey: own.anthropicApiKey || process.env.ANTHROPIC_API_KEY,
    smtpUrl: own.smtpUrl || process.env.SMTP_URL,
    facebookPageToken: own.facebookPageToken || process.env.FACEBOOK_PAGE_TOKEN,
    facebookVerifyToken: own.facebookVerifyToken || process.env.FACEBOOK_VERIFY_TOKEN,
    oidcClientSecret: own.oidcClientSecret,
  };
}

export function getChannels(org: Pick<Organization, "settings">) {
  const s = getSettings(org);
  return {
    phone: s.channels.twilioPhoneNumber || process.env.TWILIO_PHONE_NUMBER,
    whatsapp: s.channels.twilioWhatsappNumber || process.env.TWILIO_WHATSAPP_NUMBER,
    emailFrom: s.channels.emailFrom || process.env.EMAIL_FROM,
  };
}

/** Which secrets the tenant has set themselves (never returns values). */
export function secretStatus(org: Pick<Organization, "secrets">): Record<string, boolean> {
  let own: OrgSecrets = {};
  if (org.secrets) {
    try {
      own = JSON.parse(decrypt(org.secrets));
    } catch {}
  }
  const env = getSecrets({ secrets: null });
  const out: Record<string, boolean> = {};
  for (const k of SECRET_KEYS) {
    out[k] = Boolean(own[k]);
    out[`${k}_platform`] = Boolean(env[k]);
  }
  return out;
}

export async function updateSecrets(orgId: string, patch: Partial<OrgSecrets>) {
  const org = await db.organization.findUniqueOrThrow({ where: { id: orgId } });
  let own: OrgSecrets = {};
  if (org.secrets) {
    try {
      own = JSON.parse(decrypt(org.secrets));
    } catch {}
  }
  for (const k of SECRET_KEYS) {
    const v = patch[k];
    if (v === "") delete own[k];
    else if (typeof v === "string") own[k] = v.trim();
  }
  await db.organization.update({ where: { id: orgId }, data: { secrets: encrypt(JSON.stringify(own)), secretsKeyVersion: currentKeyVersion() } });
}

export function appUrl(path = ""): string {
  const base = (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "");
  return `${base}${path}`;
}

/** Hour of day in the org's timezone. */
export function localHour(timezone: string, at = new Date()): number {
  const h = new Intl.DateTimeFormat("en-US", { hour: "numeric", hour12: false, timeZone: timezone }).format(at);
  return Number(h) % 24;
}

/** Returns the next allowed time to contact (now if outside quiet hours). */
export function nextContactWindow(org: Pick<Organization, "settings" | "timezone">, at = new Date()): Date {
  const { quietHoursStart, quietHoursEnd } = getSettings(org).automation;
  let t = new Date(at);
  for (let i = 0; i < 24; i++) {
    const h = localHour(org.timezone, t);
    const quiet =
      quietHoursStart > quietHoursEnd ? h >= quietHoursStart || h < quietHoursEnd : h >= quietHoursStart && h < quietHoursEnd;
    if (!quiet) return t;
    t = new Date(t.getTime() + 60 * 60 * 1000);
    t.setMinutes(0, 0, 0);
  }
  return t;
}
