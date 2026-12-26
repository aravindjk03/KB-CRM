/**
 * The one description of what may be stored in Organization.settings.
 * Writing is strict: unknown keys and out-of-range values are refused. Reading is tolerant: each bad value
 * falls back to its default on its own, so one broken field can never take the app (or the other settings) down.
 */
import { z } from "zod";
import { DEFAULT_SETTINGS, type OrgSettings } from "./settings-defaults";

const hour = z.number().int().min(0).max(23);
const int = (min: number, max: number) => z.number().int().min(min).max(max);
const text = (max: number) => z.string().max(max);
const template = text(1500);

const sections = {
  automation: z.strictObject({
    welcomeWhatsapp: z.boolean(),
    welcomeSms: z.boolean(),
    welcomeEmail: z.boolean(),
    aiCallEnabled: z.boolean(),
    aiCallDelaySeconds: int(0, 86400),
    retryMinutes: z.array(int(5, 10080)).max(6),
    quietHoursStart: hour,
    quietHoursEnd: hour,
    hotLeadTransfer: z.boolean(),
    hotScoreThreshold: int(1, 100),
    intentAlertOpens: int(1, 50),
    reviveAfterDays: int(7, 730),
    whatsappAutoReply: z.boolean(),
    visitReminderHours: int(0, 72),
    visitFeedbackHours: int(0, 72),
  }),
  ai: z.strictObject({
    agentName: text(40),
    persona: text(1000),
    callLanguage: z.string().regex(/^[a-z]{2}-[A-Z]{2}$/),
    voice: z.string().regex(/^[A-Za-z0-9.\-]{2,60}$/),
    languages: z.array(text(30)).max(10),
    recordCalls: z.boolean(),
  }),
  templates: z.strictObject({
    welcomeWhatsapp: template,
    welcomeSms: template,
    welcomeEmailSubject: template,
    welcomeEmailBody: template,
    missedCall: template,
    visitReminder: template,
    visitFeedback: template,
  }),
  routing: z.strictObject({ strategy: z.enum(["round_robin", "area_match"]) }),
  retention: z.strictObject({
    lostLeadAnonymizeDays: int(0, 3650),
    spamDeleteDays: int(0, 3650),
    callRecordingDays: int(0, 3650),
    messageDays: int(0, 3650),
    legalHoldYears: int(0, 15),
  }),
  commissions: z.strictObject({ agentPct: z.number().min(0).max(20) }),
  ml: z.strictObject({
    intentActions: z.boolean(),
    autoExtract: z.boolean(),
    winPredictor: z.boolean(),
    bestCallTime: z.boolean(),
    duplicateFinder: z.boolean(),
    noShowPredictor: z.boolean(),
    spamLearner: z.boolean(),
  }),
  channels: z.strictObject({
    twilioPhoneNumber: text(30).optional(),
    twilioWhatsappNumber: text(30).optional(),
    emailFrom: z.string().email().max(200).or(z.literal("")).optional(),
    countryCode: z.string().regex(/^\d{1,3}$/).or(z.literal("")).optional(),
  }),
};

/** The whole document, as it must look when saved. */
export const settingsSchema: z.ZodType<OrgSettings> = z.strictObject(sections);

/** What PATCH /api/settings accepts: any part of it. */
export const settingsPatch = z
  .strictObject({
    automation: sections.automation.partial(),
    ai: sections.ai.partial(),
    templates: sections.templates.partial(),
    routing: sections.routing,
    retention: sections.retention.partial(),
    commissions: sections.commissions.partial(),
    ml: sections.ml.partial(),
    channels: sections.channels,
  })
  .partial();

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

const reported = new Set<string>();
/** Once per agency and field for as long as the process runs. Names the field, never the stored value. */
function reportOnce(orgId: string | undefined, field: string) {
  const key = `${orgId ?? "?"}:${field}`;
  if (reported.has(key) || reported.size > 5000) return;
  reported.add(key);
  console.warn(`[settings] org ${orgId ?? "?"}: stored value for "${field}" is not valid, using the default`);
}

export function readSettings(raw: unknown, orgId?: string): OrgSettings {
  const stored = isObject(raw) ? raw : {};
  if (raw !== null && raw !== undefined && !isObject(raw)) reportOnce(orgId, "(all)");
  const out: Record<string, Record<string, unknown>> = {};
  for (const [name, schema] of Object.entries(sections)) {
    const section = { ...(DEFAULT_SETTINGS as unknown as typeof out)[name] };
    const values = stored[name];
    if (isObject(values)) {
      for (const [field, fieldSchema] of Object.entries(schema.shape as Record<string, z.ZodType>)) {
        if (!Object.hasOwn(values, field) || values[field] === undefined) continue;
        const r = fieldSchema.safeParse(values[field]);
        if (r.success) section[field] = r.data;
        else reportOnce(orgId, `${name}.${field}`);
      }
    } else if (values !== undefined) reportOnce(orgId, name);
    out[name] = section;
  }
  return out as unknown as OrgSettings;
}
