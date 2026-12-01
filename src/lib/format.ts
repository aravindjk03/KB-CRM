export function money(value: number | null | undefined, currency = "INR"): string {
  if (value == null) return "—";
  const locale = currency === "INR" ? "en-IN" : "en-US";
  return new Intl.NumberFormat(locale, { style: "currency", currency, maximumFractionDigits: 0 }).format(value);
}

export function timeAgo(date: Date | string | null | undefined): string {
  if (!date) return "never";
  const d = typeof date === "string" ? new Date(date) : date;
  const s = Math.round((Date.now() - d.getTime()) / 1000);
  const abs = Math.abs(s);
  const fmt = (n: number, u: string) => `${n} ${u}${n === 1 ? "" : "s"}`;
  let out: string;
  if (abs < 60) out = fmt(abs, "sec");
  else if (abs < 3600) out = fmt(Math.round(abs / 60), "min");
  else if (abs < 86400) out = fmt(Math.round(abs / 3600), "hour");
  else out = fmt(Math.round(abs / 86400), "day");
  return s >= 0 ? `${out} ago` : `in ${out}`;
}

export function fill(template: string, vars: Record<string, string | number | null | undefined>): string {
  return template.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, k) => (vars[k] ?? "").toString());
}

export const STAGES = [
  "NEW",
  "CONTACTED",
  "QUALIFIED",
  "VISIT_SCHEDULED",
  "VISITED",
  "NEGOTIATION",
  "BOOKED",
  "CLOSED_WON",
  "CLOSED_LOST",
] as const;

export const STAGE_LABEL: Record<string, string> = {
  NEW: "New",
  CONTACTED: "Contacted",
  QUALIFIED: "Qualified",
  VISIT_SCHEDULED: "Visit booked",
  VISITED: "Visited",
  NEGOTIATION: "Negotiation",
  BOOKED: "Booked",
  CLOSED_WON: "Won",
  CLOSED_LOST: "Lost",
};

/** Request-time date helpers (server components render per request). */
export function daysAgo(n: number): Date {
  return new Date(Date.now() - n * 86400_000);
}

export function daysUntil(d: Date): number {
  return Math.max(0, Math.ceil((d.getTime() - Date.now()) / 86400_000));
}
