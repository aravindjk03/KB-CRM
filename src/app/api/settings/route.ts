import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { route, body, json, HttpError } from "@/lib/api";
import { db } from "@/lib/db";
import { getSecrets, getSettings } from "@/lib/settings";
import { invalidateNumberCache } from "@/lib/inbound";
import { settingsPatch, settingsSchema } from "@/lib/settings-schema";
import { httpUrl } from "@/lib/validators";
import { normalizePhone } from "@/lib/phone";
import twilio from "twilio";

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
  // The whole document is checked, not only the part that changed: nothing invalid is ever stored.
  const merged = settingsSchema.parse(input.settings ? deepMerge(current as unknown as Record<string, unknown>, input.settings as Record<string, unknown>) : current);
  const org = await db.organization.update({
    where: { id: user.organizationId },
    data: {
      name: input.name,
      currency: input.currency,
      timezone: input.timezone,
      brandColor: input.brandColor,
      logoUrl: input.logoUrl === "" ? null : input.logoUrl,
      settings: input.settings ? (merged as unknown as Prisma.InputJsonValue) : undefined,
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
