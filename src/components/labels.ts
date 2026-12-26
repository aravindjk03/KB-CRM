import { en } from "@/i18n/en";
import type { Key, T } from "@/i18n";

/** Readable words for values stored in the database, so people never see "walkin" or "no_answer". */

const BRANDS: Record<string, string> = {
  facebook: "Facebook", instagram: "Instagram", whatsapp: "WhatsApp", google: "Google", sms: "SMS",
  "99acres": "99acres", magicbricks: "MagicBricks", housing: "Housing.com", zillow: "Zillow", nobroker: "NoBroker", olx: "OLX",
};

function humanize(v: string) {
  const s = v.replace(/[_:-]+/g, " ").trim().toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Translated label for `${group}.${value}`, or the value written as plain words when there is no translation. */
export function label(t: T, group: string, value: string | null | undefined): string {
  if (!value) return "";
  const key = [value, value.toLowerCase().replace(/[\s-]+/g, "_")].map((v) => `${group}.${v}`).find((k) => k in en);
  return key ? t(key as Key) : (BRANDS[value.toLowerCase()] ?? humanize(value));
}

/** "portal:99acres" is stored as "<channel>:<detail>". */
export function sourceLabel(t: T, source: string | null | undefined): string {
  const [head, ...rest] = (source ?? "").split(":");
  const detail = rest.join(" ");
  if (head === "portal" && detail) return BRANDS[detail.toLowerCase()] ?? humanize(detail);
  return label(t, "source", head) + (detail ? ` (${BRANDS[detail.toLowerCase()] ?? detail})` : "");
}

/** Timeline entries are stored in English with raw stage and source codes; the common ones are translated here. */
export function activityTitle(t: T, title: string): string {
  let m = title.match(/^Stage: (\w+) \S+ (\w+)$/);
  if (m) return t("act.stage", { a: label(t, "stage", m[1]) || m[1], b: label(t, "stage", m[2]) || m[2] });
  m = title.match(/^Lead created from (.+?)( \(demo\))?$/);
  if (m) return t("act.created", { source: sourceLabel(t, m[1]) });
  m = title.match(/^Re-enquiry via (.+)$/);
  if (m) return t("act.reenquiry", { source: sourceLabel(t, m[1]) });
  m = title.match(/^Visit (checked in|completed|no show|cancelled|scheduled)\b/);
  if (m) return t("act.visit", { status: label(t, "visitStatus", m[1]) });
  m = title.match(/^Assigned to (.+)$/);
  if (m) return t("act.assigned", { name: m[1] });
  if (title === "Note") return t("act.note");
  return title.replace(/(\w+) \u2192 (\w+)/g, (_, a, b) => `${label(t, "deals.stage", a)} - ${label(t, "deals.stage", b)}`).replace(/(\d+)\u00d7/g, "$1x");
}

const as = (d: Date | string) => (typeof d === "string" ? new Date(d) : d);

/** 24 Dec, 11:30 am (the year appears only when it is not this year). */
export function dateTime(d: Date | string, locale: string, timeZone: string) {
  return new Intl.DateTimeFormat(locale, { ...dayParts(as(d)), hour: "numeric", minute: "2-digit", timeZone }).format(as(d));
}
export function date(d: Date | string, locale: string, timeZone = "UTC") {
  return new Intl.DateTimeFormat(locale, { ...dayParts(as(d)), timeZone }).format(as(d));
}
export function clock(d: Date | string, locale: string, timeZone: string) {
  return new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit", timeZone }).format(as(d));
}
function dayParts(d: Date): Intl.DateTimeFormatOptions {
  return { day: "numeric", month: "short", ...(d.getUTCFullYear() !== new Date().getUTCFullYear() ? { year: "numeric" } : {}) };
}

/** Call length as m:ss. */
export function callLength(sec: number) {
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
}

/** 45 seconds, 12 minutes, 5 hours, 3 days. */
export function timeSpan(sec: number, locale: string) {
  const [n, unit] = sec < 120 ? [sec, "second"] : sec < 7200 ? [sec / 60, "minute"] : sec < 172800 ? [sec / 3600, "hour"] : [sec / 86400, "day"];
  return new Intl.NumberFormat(locale, { style: "unit", unit: unit as string, unitDisplay: "long", maximumFractionDigits: 0 }).format(n as number);
}

const SCALES = { INR: [[1e7, " Cr"], [1e5, " L"]], other: [[1e6, "M"], [1e3, "K"]] } as const;

/** Rs 1.3 Cr / $1.3M, for totals where the last digit does not matter. Written out here because browsers and Node shorten differently. */
export function moneyShort(v: number, currency: string) {
  const [size, unit] = SCALES[currency === "INR" ? "INR" : "other"].find(([n]) => Math.abs(v) >= n) ?? [1, ""];
  return new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", { style: "currency", currency, minimumFractionDigits: 0, maximumFractionDigits: size === 1 ? 0 : 1 }).format(v / size) + unit;
}

/** Start and end of today where the agency works (an hour off on the two days a year clocks change). */
export function today(timeZone: string) {
  const now = new Date();
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone, hourCycle: "h23", hour: "numeric", minute: "numeric", second: "numeric" }).formatToParts(now).map((x) => [x.type, Number(x.value)]));
  const start = new Date(now.getTime() - (p.hour * 3600 + p.minute * 60 + p.second) * 1000 - now.getMilliseconds());
  return { now, start, end: new Date(start.getTime() + 86400_000) };
}
