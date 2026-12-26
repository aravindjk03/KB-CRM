import type { Organization } from "@prisma/client";
import { db } from "./db";
import { currentKeyVersion, decrypt, encrypt } from "./crypto";
import { DEFAULT_SETTINGS, type OrgSettings } from "./settings-defaults";
import { readSettings } from "./settings-schema";

export { DEFAULT_SETTINGS, type OrgSettings };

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

/** The agency's settings on top of the defaults. Never throws: a stored value that isn't valid is replaced by its default. */
export function getSettings(org: Pick<Organization, "settings"> & { id?: string }): OrgSettings {
  return readSettings(org.settings, org.id);
}

/**
 * Thrown when a tenant has stored secrets that cannot be decrypted (e.g. a key was
 * removed from ENCRYPTION_KEYS). We never silently fall back to platform credentials
 * in that case: the tenant's traffic would go out on the platform's account, and a later
 * save would overwrite (erase) their real secrets.
 */
export class SecretsUnreadableError extends Error {
  constructor(public orgId?: string) {
    super("Stored integration secrets cannot be decrypted. Check ENCRYPTION_KEYS (a key version may be missing).");
  }
}

function ownSecrets(org: Pick<Organization, "secrets"> & { id?: string }): OrgSecrets {
  if (!org.secrets) return {};
  try {
    return JSON.parse(decrypt(org.secrets)) as OrgSecrets;
  } catch {
    console.error(`[secrets] cannot decrypt secrets for org ${org.id ?? "?"}; refusing to fall back to platform credentials`);
    throw new SecretsUnreadableError(org.id);
  }
}

/** True when the tenant has stored secrets we cannot read. */
export function secretsUnreadable(org: Pick<Organization, "secrets">): boolean {
  try {
    ownSecrets(org);
    return false;
  } catch {
    return true;
  }
}

/** Tenant secrets, falling back to platform-level env vars (SaaS mode: the platform supplies them). */
export function getSecrets(org: Pick<Organization, "secrets"> & { id?: string }): OrgSecrets {
  const own = ownSecrets(org);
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
  let unreadable = false;
  try {
    own = ownSecrets(org);
  } catch {
    unreadable = true;
  }
  const env = getSecrets({ secrets: null });
  const out: Record<string, boolean> = { unreadable };
  for (const k of SECRET_KEYS) {
    out[k] = Boolean(own[k]);
    out[`${k}_platform`] = Boolean(env[k]);
  }
  return out;
}

export async function updateSecrets(orgId: string, patch: Partial<OrgSecrets>) {
  const org = await db.organization.findUniqueOrThrow({ where: { id: orgId } });
  // Throws SecretsUnreadableError rather than re-encrypting {} over secrets we can't read.
  const own = ownSecrets(org);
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
function tzOffsetMs(tz: string, at: Date): number {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(at);
  const g = (k: string) => Number(parts.find((p) => p.type === k)?.value);
  return Date.UTC(g("year"), g("month") - 1, g("day"), g("hour") % 24, g("minute"), g("second")) - Math.floor(at.getTime() / 1000) * 1000;
}

export function nextContactWindow(org: Pick<Organization, "settings" | "timezone">, at = new Date()): Date {
  const { quietHoursStart, quietHoursEnd } = getSettings(org).automation;
  let t = new Date(at);
  for (let i = 0; i < 24; i++) {
    const h = localHour(org.timezone, t);
    const quiet =
      quietHoursStart > quietHoursEnd ? h >= quietHoursStart || h < quietHoursEnd : h >= quietHoursStart && h < quietHoursEnd;
    if (!quiet) return t;
    // next top of the hour in the ORG's timezone (half-hour zones like IST included)
    const off = tzOffsetMs(org.timezone, t);
    t = new Date(Math.floor((t.getTime() + off) / 3600_000) * 3600_000 + 3600_000 - off);
  }
  return t;
}
