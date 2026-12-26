// S5 domain proof, E12 configuration check, E13 request ids, A7 settings validation, import rows, honest follow-up.
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Organization } from "@prisma/client";

vi.mock("@/lib/db", () => ({ db: {} }));

import { checkEnv, enforceEnv } from "@/lib/env";
import { followUpFor } from "@/lib/follow-up";
import { parseRow } from "@/lib/lead-import";
import { requestIdFrom } from "@/lib/request-id";
import { DEFAULT_SETTINGS, getSettings } from "@/lib/settings";
import { readSettings, settingsPatch, settingsSchema } from "@/lib/settings-schema";
import { hasProof, isPublicMailDomain, txtRecord } from "@/lib/sso-domains";
import { encrypt } from "@/lib/crypto";

afterEach(() => vi.restoreAllMocks());

const strong = "k".repeat(44);
const good = { DATABASE_URL: "postgresql://u:p@db/x", AUTH_SECRET: `a${strong}`, ENCRYPTION_KEY: `b${strong}`, APP_URL: "https://crm.example.com", CRON_SECRET: strong };

describe("configuration check (E12)", () => {
  it("accepts the Render deployment, with or without CRON_SECRET", () => {
    const render = { ...good, BILLING_ENABLED: "false", DEFAULT_COUNTRY_CODE: "91", CLIENT_IP_HEADER: "cf-connecting-ip", WORKER_CONCURRENCY: "2", DOCUMENT_QUOTA_MB: "100" };
    expect(checkEnv(render)).toEqual({ errors: [], warnings: [] });
    expect(checkEnv({ ...render, CRON_SECRET: undefined }).errors).toEqual([]);
    expect(checkEnv({ ...render, APP_URL: undefined, RENDER_EXTERNAL_URL: "https://x.onrender.com" }).errors).toEqual([]);
  });

  it("names every missing required value", () => {
    const { errors } = checkEnv({});
    for (const k of ["DATABASE_URL", "AUTH_SECRET", "ENCRYPTION_KEY", "APP_URL"]) expect(errors.some((e) => e.includes(k)), k).toBe(true);
  });

  it("refuses weak, malformed and example values", () => {
    const errors = (o: Record<string, string>) => checkEnv({ ...good, ...o }).errors.length;
    expect(errors({ AUTH_SECRET: "short" })).toBe(1);
    expect(errors({ AUTH_SECRET: "generate: openssl rand -base64 48" })).toBe(1);
    expect(errors({ ENCRYPTION_KEY: "secret" })).toBe(1);
    expect(checkEnv({ ...good, ENCRYPTION_KEYS: "nonsense" }).errors.join()).toContain("malformed");
    expect(errors({ DATABASE_URL: "mysql://x" })).toBe(1);
    expect(errors({ APP_URL: "crm.example.com" })).toBe(1);
  });

  it("judges only the current encryption key, so a weak old one can be rotated out", () => {
    expect(checkEnv({ ...good, ENCRYPTION_KEY: undefined, ENCRYPTION_KEYS: `v2:${strong},v1:old` }).errors).toEqual([]);
  });

  it("warns about half-finished options without stopping the app", () => {
    const { errors, warnings } = checkEnv({ ...good, SMTP_URL: "smtp://x", TWILIO_ACCOUNT_SID: "AC1", BILLING_ENABLED: "true", TWILIO_SKIP_SIGNATURE: "true", WORKER_CONCURRENCY: "lots" });
    expect(errors).toEqual([]);
    for (const k of ["EMAIL_FROM", "TWILIO_AUTH_TOKEN", "STRIPE_SECRET_KEY", "TWILIO_SKIP_SIGNATURE", "WORKER_CONCURRENCY"]) expect(warnings.some((w) => w.includes(k)), k).toBe(true);
  });

  it("never prints a value", () => {
    const secret = "sup3rs3cret";
    const { errors, warnings } = checkEnv({ DATABASE_URL: secret, AUTH_SECRET: secret, ENCRYPTION_KEY: secret, APP_URL: secret, CRON_SECRET: secret, WORKER_CONCURRENCY: secret, CLIENT_IP_HEADER: secret, ENCRYPTION_KEYS: secret });
    expect([...errors, ...warnings].join("\n")).not.toContain(secret);
  });

  it("exits in production only", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const exit = vi.spyOn(process, "exit").mockImplementation((() => {}) as never);
    enforceEnv("test", { NODE_ENV: "development" });
    enforceEnv("test", { ...good, NODE_ENV: "production" });
    expect(exit).not.toHaveBeenCalled();
    enforceEnv("test", { ...good, AUTH_SECRET: "", NODE_ENV: "production" });
    expect(exit).toHaveBeenCalledWith(1);
  });
});

describe("request ids (E13)", () => {
  it("keeps a sane incoming id and replaces anything else", () => {
    expect(requestIdFrom("abc-123_def.456")).toBe("abc-123_def.456");
    for (const bad of [null, "", "short", "has space here", 'quote"injection', "line\nbreak-line", "x".repeat(200)]) expect(requestIdFrom(bad)).toMatch(/^[0-9a-f-]{36}$/);
  });
});

describe("agency settings (A7)", () => {
  it("the defaults are valid and an empty document reads as the defaults", () => {
    expect(settingsSchema.parse(DEFAULT_SETTINGS)).toEqual(DEFAULT_SETTINGS);
    for (const raw of [{}, null, undefined]) expect(readSettings(raw)).toEqual(DEFAULT_SETTINGS);
  });

  it("replaces only the bad values, and says so once without printing them", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const stored = { automation: { quietHoursStart: 99, aiCallDelaySeconds: 30, retryMinutes: "soon" }, ai: "broken", retention: { messageDays: -1 }, channels: { emailFrom: "SENSITIVE" } };
    const read = () => getSettings({ settings: stored, id: "org-a7" });
    const s = read();
    expect(s.automation).toEqual({ ...DEFAULT_SETTINGS.automation, aiCallDelaySeconds: 30 });
    expect(s.ai).toEqual(DEFAULT_SETTINGS.ai);
    expect(s.retention).toEqual(DEFAULT_SETTINGS.retention);
    expect(s.channels.emailFrom).toBeUndefined();
    const lines = warn.mock.calls.map((c) => String(c[0]));
    expect(lines).toHaveLength(5);
    expect(lines.join()).toContain("automation.quietHoursStart");
    expect(lines.join()).not.toContain("SENSITIVE");
    read();
    expect(warn).toHaveBeenCalledTimes(5);
  });

  it("never throws, whatever is stored", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    for (const raw of [[], "x", 5, true, { automation: null }, { automation: [] }, { ml: { spamLearner: "yes" } }, { __proto__: { automation: 1 } }, { nonsense: 1 }]) expect(settingsSchema.safeParse(readSettings(raw)).success).toBe(true);
  });

  it("does not let one agency's settings change the shared defaults", () => {
    const s = readSettings({});
    s.automation.aiCallEnabled = false;
    expect(DEFAULT_SETTINGS.automation.aiCallEnabled).toBe(true);
  });

  it("writes are strict: unknown keys and out-of-range values are refused", () => {
    expect(settingsPatch.safeParse({ automation: { aiCallDelaySeconds: 30 } }).success).toBe(true);
    expect(settingsPatch.safeParse({ templates: { missedCall: "Hi" } }).success).toBe(true);
    for (const bad of [{ evil: 1 }, { automation: { evil: 1 } }, { templates: { evil: "x" } }, { automation: { quietHoursStart: 24 } }]) expect(settingsPatch.safeParse(bad).success).toBe(false);
  });
});

describe("SSO domain proof (S5)", () => {
  const token = "ab".repeat(24);
  it("asks for one specific TXT record", () => {
    expect(txtRecord({ domain: "abcrealty.com", token })).toEqual({ name: "_proppulse.abcrealty.com", value: `proppulse-verify=${token}` });
  });
  it("finds the token among other records, split into chunks or pasted with quotes, and nothing less than an exact match", () => {
    expect(hasProof([["v=spf1 -all"], [`proppulse-verify=${token}`]], token)).toBe(true);
    expect(hasProof([["proppulse-verify=", token]], token)).toBe(true);
    expect(hasProof([[`"proppulse-verify=${token}"`]], token)).toBe(true);
    for (const bad of [[], [["proppulse-verify="]], [[token]], [[`proppulse-verify=${token}x`]], [[`proppulse-verify=${"cd".repeat(24)}`]]]) expect(hasProof(bad, token)).toBe(false);
  });
  it("knows public mail domains", () => {
    expect(["gmail.com", "Outlook.com", "yahoo.co.in", "rediffmail.com"].every(isPublicMailDomain)).toBe(true);
    expect(isPublicMailDomain("abcrealty.com")).toBe(false);
  });
});

describe("CSV import rows (X15)", () => {
  const opts = { allConsented: false, countryCode: "91" };
  it("reads the usual columns and never assumes consent", () => {
    expect(parseRow({ Name: "Asha", Mobile: "9840012345", budget: "80 lakh", location: "Adyar; Velachery" }, opts)).toMatchObject({ name: "Asha", phone: "9840012345", budgetMax: 8_000_000, locations: ["Adyar", "Velachery"], source: "import", consent: false });
    expect(parseRow({ name: "Asha", phone: "9840012345", consent: "yes" }, opts).consent).toBe(true);
    expect(parseRow({ name: "Asha", phone: "9840012345" }, { ...opts, allConsented: true }).consent).toBe(true);
  });
  it("treats placeholder cells as empty, so 'n/a' never merges strangers into one lead", () => {
    expect(parseRow({ name: "Asha", phone: "9840012345", email: "n/a" }, opts).email).toBeNull();
    expect(() => parseRow({ name: "Asha", phone: "-", email: "none" }, opts)).toThrow("needs a phone or email");
  });
  it("says what is wrong with a row", () => {
    expect(() => parseRow({ phone: "9840012345" }, opts)).toThrow("missing name");
    expect(() => parseRow({ name: "Asha", phone: "12" }, opts)).toThrow("phone number is not valid");
    expect(() => parseRow({ name: "Asha", email: "not-an-email" }, opts)).toThrow(/^email: /);
  });
});

describe("what the enquiry confirmation promises", () => {
  const org = (settings: object = {}, secrets: object | null = { twilioAccountSid: "AC1", twilioAuthToken: "t" }) =>
    ({ id: "o", plan: "SELF_HOSTED", timezone: "Asia/Kolkata", settings: { channels: { twilioPhoneNumber: "+911111111111", twilioWhatsappNumber: "+911111111112" }, ...settings }, secrets: secrets ? encrypt(JSON.stringify(secrets)) : null }) as unknown as Organization;
  const input = { phone: "9840012345", email: null, consent: true };
  const noon = new Date("2026-12-23T06:30:00Z"); // 12:00 in India
  const night = new Date("2026-12-23T18:30:00Z"); // midnight in India
  for (const k of ["TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "TWILIO_PHONE_NUMBER", "TWILIO_WHATSAPP_NUMBER", "SMTP_URL", "EMAIL_FROM", "BILLING_ENABLED"]) delete process.env[k];

  it("promises a message and a call only when both are set up", async () => {
    expect(await followUpFor(org(), input, noon)).toEqual({ next: "message_and_call", when: "soon" });
    expect(await followUpFor(org({}, null), input, noon)).toEqual({ next: "person" });
    expect(await followUpFor(org({ automation: { aiCallEnabled: false } }), input, noon)).toEqual({ next: "message", when: "soon" });
    expect(await followUpFor(org({ automation: { welcomeWhatsapp: false } }), input, noon)).toEqual({ next: "call", when: "soon" });
  });
  it("respects contact hours and a long call delay", async () => {
    expect(await followUpFor(org(), input, night)).toEqual({ next: "message_and_call", when: "later" });
    expect(await followUpFor(org({ automation: { aiCallDelaySeconds: 7200 } }), input, noon)).toEqual({ next: "message_and_call", when: "later" });
  });
  it("promises nothing automatic without consent, a usable phone, or readable credentials", async () => {
    expect(await followUpFor(org(), { ...input, consent: false }, noon)).toEqual({ next: "person" });
    expect(await followUpFor(org(), { ...input, phone: "12" }, noon)).toEqual({ next: "person" });
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await followUpFor({ ...org(), secrets: "v9.broken" } as Organization, input, noon)).toEqual({ next: "person" });
  });
  it("counts email as a message only if an address was given", async () => {
    const mail = org({ channels: { emailFrom: "hello@example.com" } }, { smtpUrl: "smtp://x" });
    expect(await followUpFor(mail, input, noon)).toEqual({ next: "person" });
    expect(await followUpFor(mail, { ...input, email: "asha@example.com" }, noon)).toEqual({ next: "message", when: "soon" });
  });
});
