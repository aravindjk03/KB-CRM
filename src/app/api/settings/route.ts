import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { route, body, json, HttpError } from "@/lib/api";
import { db } from "@/lib/db";
import { getSecrets, getSettings } from "@/lib/settings";
import { invalidateNumberCache } from "@/lib/inbound";
import { httpUrl } from "@/lib/validators";
import { normalizePhone } from "@/lib/phone";
import twilio from "twilio";

const hour = z.number().int().min(0).max(23);
const text = (max: number) => z.string().max(max);

// Strict schema: unknown keys are rejected so tenants can't inject arbitrary configuration.
const settingsPatch = z
  .object({
    automation: z
      .object({
        welcomeWhatsapp: z.boolean(),
        welcomeSms: z.boolean(),
        welcomeEmail: z.boolean(),
        aiCallEnabled: z.boolean(),
        aiCallDelaySeconds: z.number().int().min(0).max(86400),
        retryMinutes: z.array(z.number().int().min(5).max(10080)).max(6),
        quietHoursStart: hour,
        quietHoursEnd: hour,
        hotLeadTransfer: z.boolean(),
        hotScoreThreshold: z.number().int().min(1).max(100),
        intentAlertOpens: z.number().int().min(1).max(50),
        reviveAfterDays: z.number().int().min(7).max(730),
        whatsappAutoReply: z.boolean(),
        visitReminderHours: z.number().int().min(0).max(72),
        visitFeedbackHours: z.number().int().min(0).max(72),
      })
      .partial()
      .strict(),
    ai: z
      .object({
        agentName: text(40),
        persona: text(1000),
        callLanguage: z.string().regex(/^[a-z]{2}-[A-Z]{2}$/),
        voice: z.string().regex(/^[A-Za-z0-9.\-]{2,60}$/),
        languages: z.array(text(30)).max(10),
      })
      .partial()
      .strict(),
    templates: z.record(z.string().regex(/^[a-zA-Z]+$/).max(40), text(1500)),
    routing: z.object({ strategy: z.enum(["round_robin", "area_match"]) }).strict(),
    retention: z
      .object({
        lostLeadAnonymizeDays: z.number().int().min(0).max(3650),
        spamDeleteDays: z.number().int().min(0).max(3650),
        callRecordingDays: z.number().int().min(0).max(3650),
        messageDays: z.number().int().min(0).max(3650),
        legalHoldYears: z.number().int().min(0).max(15),
      })
      .partial()
      .strict(),
    commissions: z.object({ agentPct: z.number().min(0).max(20) }).partial().strict(),
    ml: z
      .object({ intentActions: z.boolean(), autoExtract: z.boolean(), winPredictor: z.boolean(), bestCallTime: z.boolean(), duplicateFinder: z.boolean(), noShowPredictor: z.boolean(), spamLearner: z.boolean() })
      .partial()
      .strict(),
    channels: z
      .object({ twilioPhoneNumber: text(30), twilioWhatsappNumber: text(30), emailFrom: z.string().email().max(200).or(z.literal("")), countryCode: z.string().regex(/^\d{1,3}$/).or(z.literal("")) })
      .partial()
      .strict(),
  })
  .partial()
  .strict();

const schema = z
  .object({
    name: z.string().trim().min(2).max(100).optional(),
    currency: z.string().regex(/^[A-Z]{3}$/).optional(),
    timezone: z.string().max(60).refine((tz) => { try { new Intl.DateTimeFormat("en", { timeZone: tz }); return true; } catch { return false; } }, "Unknown timezone").optional(),
    brandColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
    logoUrl: httpUrl.nullable().optional().or(z.literal("")),
    settings: settingsPatch.optional(),
  })
  .strict();

/**
 * A tenant may only claim a sender number that (a) isn't the platform's shared number,
 * (b) isn't claimed by another tenant and (c) exists in the tenant's OWN Twilio account.
 * Otherwise one agency could hijack another's inbound WhatsApp/calls.
 */
async function verifyNumbers(orgId: string, secrets: ReturnType<typeof getSecrets>, ownTwilio: boolean, numbers: string[]) {
  const platform = [process.env.TWILIO_PHONE_NUMBER, process.env.TWILIO_WHATSAPP_NUMBER].map((n) => normalizePhone(n)).filter(Boolean);
  const others = await db.organization.findMany({ where: { id: { not: orgId } }, select: { settings: true } });
  const taken = new Set(others.flatMap((o) => { const c = getSettings(o).channels; return [c.twilioPhoneNumber, c.twilioWhatsappNumber].map((n) => normalizePhone(n)); }).filter(Boolean));
  for (const raw of numbers) {
    const n = normalizePhone(raw);
    if (!n) throw new HttpError(400, `Invalid phone number: ${raw}`);
    if (platform.includes(n)) throw new HttpError(400, "That is the platform's shared number — leave the field blank to use it.");
    if (taken.has(n)) throw new HttpError(409, "That number is already registered to another account.");
    if (!ownTwilio) throw new HttpError(400, "To use your own number, first save your own Twilio Account SID and Auth Token.");
    try {
      const found = await twilio(secrets.twilioAccountSid!, secrets.twilioAuthToken!).incomingPhoneNumbers.list({ phoneNumber: n, limit: 1 });
      if (!found.length) throw new HttpError(400, `${n} was not found in your Twilio account.`);
    } catch (e) {
      if (e instanceof HttpError) throw e;
      throw new HttpError(400, "Couldn't verify the number with Twilio — check your Twilio credentials.");
    }
  }
}

export const PATCH = route("admin", async (req, user) => {
  const input = await body(req, schema);
  const current = getSettings(user.organization);
  const ch = input.settings?.channels;
  if (ch) {
    const own = getSecrets({ secrets: user.organization.secrets });
    const platformOnly = getSecrets({ secrets: null });
    const ownTwilio = Boolean(own.twilioAccountSid && own.twilioAuthToken && own.twilioAccountSid !== platformOnly.twilioAccountSid);
    const changed = [ch.twilioPhoneNumber, ch.twilioWhatsappNumber].filter(
      (n, i) => n && normalizePhone(n) !== normalizePhone(i === 0 ? current.channels.twilioPhoneNumber : current.channels.twilioWhatsappNumber),
    ) as string[];
    if (changed.length) await verifyNumbers(user.organizationId, own, ownTwilio, changed);
    for (const k of ["twilioPhoneNumber", "twilioWhatsappNumber"] as const) if (ch[k]) ch[k] = normalizePhone(ch[k])!;
    invalidateNumberCache();
  }
  if (input.settings?.templates) {
    const allowed = Object.keys(current.templates);
    for (const k of Object.keys(input.settings.templates)) if (!allowed.includes(k)) throw new HttpError(400, `Unknown template: ${k}`);
  }
  const merged = input.settings ? deepMerge(current as unknown as Record<string, unknown>, input.settings as Record<string, unknown>) : current;
  const org = await db.organization.update({
    where: { id: user.organizationId },
    data: {
      name: input.name,
      currency: input.currency,
      timezone: input.timezone,
      brandColor: input.brandColor,
      logoUrl: input.logoUrl === "" ? null : input.logoUrl,
      settings: merged as unknown as Prisma.InputJsonValue,
    },
  });
  return json({ ok: true, settings: getSettings(org) });
});

function deepMerge(a: Record<string, unknown>, b: Record<string, unknown>): Record<string, unknown> {
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) {
    const av = a[k];
    out[k] = v && typeof v === "object" && !Array.isArray(v) && av && typeof av === "object" && !Array.isArray(av) ? deepMerge(av as Record<string, unknown>, v as Record<string, unknown>) : v;
  }
  return out;
}
