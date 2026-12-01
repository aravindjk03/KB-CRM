import type { Lead } from "@prisma/client";

const SOURCE_POINTS: Record<string, number> = {
  referral: 15,
  walkin: 15,
  partner: 10,
  website: 8,
  whatsapp: 8,
  facebook: 4,
  api: 5,
};

const STAGE_POINTS: Record<string, number> = {
  NEW: 0,
  CONTACTED: 5,
  QUALIFIED: 12,
  VISIT_SCHEDULED: 18,
  VISITED: 22,
  NEGOTIATION: 28,
  BOOKED: 35,
  CLOSED_WON: 35,
  CLOSED_LOST: -40,
};

/** Fast, explainable rule-based score (0-100). AI re-scores after calls via post-call analysis. */
export function ruleScore(lead: Partial<Lead>): { score: number; reasons: string[] } {
  const reasons: string[] = [];
  let s = 0;
  const add = (n: number, why: string) => {
    s += n;
    if (n) reasons.push(`${n > 0 ? "+" : ""}${n} ${why}`);
  };
  if (lead.phoneNormalized || lead.phone) add(10, "phone provided");
  if (lead.email) add(4, "email provided");
  if (lead.budgetMax || lead.budgetMin) add(12, "budget known");
  if (lead.locations?.length) add(8, "preferred location known");
  if (lead.propertyTypes?.length || lead.bedrooms) add(5, "property type known");
  const t = (lead.timeline || "").toLowerCase();
  if (t.includes("immediate") || t.includes("now") || t.includes("week")) add(20, "buying immediately");
  else if (t.includes("1-3") || t.includes("month")) add(12, "buying within months");
  else if (t.includes("explor")) add(2, "just exploring");
  const src = (lead.source || "").split(":")[0];
  add(SOURCE_POINTS[src] ?? (src === "portal" ? 5 : 3), `source: ${lead.source}`);
  add(Math.min(20, (lead.heatScore ?? 0) * 4), "engagement with links");
  add(STAGE_POINTS[lead.stage ?? "NEW"] ?? 0, `stage ${lead.stage ?? "NEW"}`);
  if (lead.doNotContact) add(-30, "do not contact");
  return { score: Math.max(0, Math.min(100, s)), reasons };
}

const DISPOSABLE = ["mailinator.com", "tempmail.com", "10minutemail.com", "guerrillamail.com", "yopmail.com", "trashmail.com"];

export function looksLikeSpam(input: { name?: string | null; email?: string | null; phone?: string | null; notes?: string | null }): string | null {
  const name = (input.name || "").trim().toLowerCase();
  if (!name || name.length < 2) return "missing name";
  if (/^(test|asdf|qwerty|xxx|abc|aaa+)\b/.test(name)) return "test/placeholder name";
  if (/(.)\1{4,}/.test(name)) return "repeated characters";
  if (/https?:\/\//.test(input.notes || "") && /(casino|crypto|loan approved|seo services|viagra)/i.test(input.notes || ""))
    return "spam content";
  const domain = input.email?.split("@")[1]?.toLowerCase();
  if (domain && DISPOSABLE.includes(domain)) return "disposable email";
  if (!input.phone && !input.email) return "no contact details";
  return null;
}
