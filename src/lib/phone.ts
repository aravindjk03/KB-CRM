/** Calling codes for the timezones agencies most often use; the org can also set one explicitly. */
const TZ_CODES: [RegExp, string][] = [
  [/^Asia\/(Kolkata|Calcutta)$/, "91"],
  [/^Asia\/Dubai$/, "971"],
  [/^Asia\/Singapore$/, "65"],
  [/^Asia\/(Colombo)$/, "94"],
  [/^Asia\/(Karachi)$/, "92"],
  [/^Asia\/(Dhaka)$/, "880"],
  [/^Asia\/(Kathmandu)$/, "977"],
  [/^Asia\/(Riyadh)$/, "966"],
  [/^Europe\/London$/, "44"],
  [/^Australia\//, "61"],
  [/^America\/(New_York|Chicago|Denver|Los_Angeles|Phoenix|Anchorage|Toronto|Vancouver|Detroit|Halifax|Edmonton|Winnipeg)$/, "1"],
  [/^Pacific\/Honolulu$/, "1"],
];

/** The default country calling code for an organization's locally-written numbers (no +). */
export function countryCodeFor(org: { timezone?: string | null; settings?: unknown }): string {
  const explicit = (org.settings as { channels?: { countryCode?: string } } | null)?.channels?.countryCode;
  if (explicit && /^\d{1,4}$/.test(explicit)) return explicit;
  const tz = org.timezone ?? "";
  for (const [re, code] of TZ_CODES) if (re.test(tz)) return code;
  return process.env.DEFAULT_COUNTRY_CODE || "91";
}

/** Normalizes to E.164-ish digits with leading +. Assumes a default country code for local numbers. */
export function normalizePhone(raw: string | null | undefined, defaultCountryCode = process.env.DEFAULT_COUNTRY_CODE || "91"): string | null {
  if (!raw) return null;
  // Drop extensions ("98765 43210 x12", "ext. 5", "#12") rather than folding them into the number
  const trimmed = raw.trim().split(/\s*(?:x|ext\.?|extension|#)\s*\d+\s*$/i)[0].trim();
  const digits = trimmed.replace(/\D/g, "");
  if (digits.length < 8 || digits.length > 15) return null;
  if (trimmed.startsWith("+")) return `+${digits}`;
  if (digits.startsWith("00")) return `+${digits.slice(2)}`;
  if (defaultCountryCode === "1" && digits.length === 11 && digits.startsWith("1")) return `+${digits}`;
  // national trunk prefix: 098400 12345 (IN), 050 123 4567 (AE), 07700 900123 (UK)
  if (digits.startsWith("0")) return `+${defaultCountryCode}${digits.slice(1)}`;
  // already carries the country code, just without "+"
  if (digits.length >= 11 && digits.startsWith(defaultCountryCode)) return `+${digits}`;
  if (digits.length <= 10) return `+${defaultCountryCode}${digits}`;
  return `+${digits}`;
}
