/**
 * A2 — Rule-based extraction of requirements from free text (WhatsApp messages, notes, form comments).
 * English, Hinglish, Hindi and Tamil. No model, no tokens, deterministic and instant.
 */
export type Extracted = {
  budgetMin?: number;
  budgetMax?: number;
  bedrooms?: number;
  intent?: "buy" | "rent" | "sell" | "invest";
  timeline?: string;
  locations?: string[];
  propertyTypes?: string[];
  needsLoan?: boolean;
};

const UNIT: [RegExp, number][] = [
  [/^(cr|crs|crore|crores|करोड़|करोड|கோடி)$/i, 1e7],
  [/^(l|lac|lacs|lakh|lakhs|lk|लाख|லட்சம்|லட்சம|லட்ச)$/i, 1e5],
  [/^(m|mn|million|millions)$/i, 1e6],
  [/^(k|thousand|हज़ार|हजार|ஆயிரம்)$/i, 1e3],
];

const NUM = String.raw`(\d+(?:[.,]\d+)?)`;
const UNITS = String.raw`(cr|crs|crore|crores|करोड़|करोड|கோடி|l|lac|lacs|lakh|lakhs|lk|लाख|லட்சம்|லட்சம|லட்ச|m|mn|million|millions|k|thousand|हज़ार|हजार|ஆயிரம்)`;
const AMOUNT = new RegExp(String.raw`(?:₹|rs\.?|inr)?\s*${NUM}\s*(?:-|to|से|முதல்)?\s*(?:${NUM})?\s*${UNITS}(?![a-z])`, "giu");
const PLAIN_RUPEES = /(?:₹|rs\.?|inr)\s*(\d{1,3}(?:,\d{2,3})+|\d{5,})/giu;

function unitValue(u: string) {
  for (const [re, v] of UNIT) if (re.test(u)) return v;
  return 1;
}

function num(s: string) {
  return Number(s.replace(/,/g, ""));
}

export function parseBudget(text: string): Pick<Extracted, "budgetMin" | "budgetMax"> {
  const t = text.toLowerCase();
  const values: { min?: number; max?: number; at: number }[] = [];
  for (const m of t.matchAll(AMOUNT)) {
    const mult = unitValue(m[3]);
    const a = num(m[1]) * mult;
    const b = m[2] ? num(m[2]) * mult : undefined;
    values.push(b ? { min: Math.min(a, b), max: Math.max(a, b), at: m.index! } : { max: a, at: m.index! });
  }
  if (!values.length) for (const m of t.matchAll(PLAIN_RUPEES)) values.push({ max: num(m[1]), at: m.index! });
  if (!values.length) return {};
  const v = values[0];
  if (v.min !== undefined) return { budgetMin: Math.round(v.min), budgetMax: Math.round(v.max!) };
  const before = t.slice(Math.max(0, v.at - 25), v.at);
  if (/(above|more than|minimum|min|at least|से ज़्यादा|से ऊपर|மேல்)\s*$/.test(before)) return { budgetMin: Math.round(v.max!) };
  return { budgetMax: Math.round(v.max!) };
}

export function parseBedrooms(text: string): number | undefined {
  const t = text.toLowerCase();
  const m = /(\d)\s*(?:-|\s)?\s*(?:bhk|bh k|b\.h\.k|bed ?rooms?|beds?|br\b|बीएचके|बेडरूम|பிஹெச்கே|படுக்கையறை)/iu.exec(t);
  if (m) return Number(m[1]);
  if (/\b1\s*rk\b/.test(t)) return 1;
  const words: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, ek: 1, do: 2, teen: 3, char: 4, ஒரு: 1, இரண்டு: 2, மூன்று: 3 };
  const w = /\b(one|two|three|four|five|ek|do|teen|char)\s*(?:bhk|bed ?rooms?)/i.exec(t);
  return w ? words[w[1]] : undefined;
}

export function parseIntent(text: string): Extracted["intent"] {
  const t = text.toLowerCase();
  if (/\b(rent|rental|renting|lease|kiraya|kiraye|kiraaya)\b|किराय|வாடகை|குத்தகை/.test(t)) return "rent";
  if (/\b(sell|selling|resale of my)\b|बेचना|बेचनी|விற்க/.test(t)) return "sell";
  if (/\b(invest|investment|roi|rental yield)\b|निवेश|முதலீடு/.test(t)) return "invest";
  if (/\b(buy|buying|purchase|own home)\b|खरीद|வாங்க/.test(t)) return "buy";
  return undefined;
}

export function parseTimeline(text: string): string | undefined {
  const t = text.toLowerCase();
  if (/\b(asap|immediately|urgent|right away|this week|turant|jaldi)\b|तुरंत|जल्दी|உடனடியாக|உடனே|அவசரம்/.test(t)) return "immediate";
  if (/\b(next month|in a month|1-3 months|within 3 months|couple of months|agle mahine)\b|अगले महीने|அடுத்த மாதம்/.test(t)) return "1-3 months";
  if (/\b(3-6 months|six months|by year end|later this year)\b|छह महीने|ஆறு மாதம்/.test(t)) return "3-6 months";
  if (/\b(just looking|exploring|just checking|no hurry|not urgent)\b|बस देख|சும்மா பார்க்கிறேன்/.test(t)) return "exploring";
  return undefined;
}

const TYPES: [RegExp, string][] = [
  [/\b(flat|apartment|apt)\b|फ़्लैट|फ्लैट|அடுக்குமாடி/i, "apartment"],
  [/\bvilla\b|विला|வில்லா/i, "villa"],
  [/\b(plot|land|site)\b|प्लॉट|ज़मीन|மனை|நிலம்/i, "plot"],
  [/\b(independent house|individual house|bungalow)\b|मकान|தனி வீடு/i, "independent house"],
  [/\b(office|commercial space)\b|ऑफिस|அலுவலகம்/i, "office"],
  [/\b(shop|showroom)\b|दुकान|கடை/i, "shop"],
];

export function parseTypes(text: string): string[] {
  return TYPES.filter(([re]) => re.test(text)).map(([, v]) => v);
}

export function parseLoan(text: string): boolean | undefined {
  const t = text.toLowerCase();
  if (/\b(no loan|without loan|full payment|cash buyer)\b|लोन नहीं|கடன் தேவையில்லை/.test(t)) return false;
  if (/\b(home loan|loan|emi|finance)\b|लोन|ऋण|கடன்/.test(t)) return true;
  return undefined;
}

/** Matches known localities (from the agency's own listings and leads). */
export function parseLocations(text: string, gazetteer: string[]): string[] {
  const t = ` ${text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ")} `;
  const found = new Set<string>();
  for (const place of gazetteer) {
    const p = place.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
    if (p.length >= 3 && t.includes(` ${p} `)) found.add(place);
  }
  return [...found];
}

export function extractRequirements(text: string, gazetteer: string[] = []): Extracted {
  const out: Extracted = { ...parseBudget(text) };
  const bed = parseBedrooms(text);
  if (bed !== undefined) out.bedrooms = bed;
  const intent = parseIntent(text);
  if (intent) out.intent = intent;
  const tl = parseTimeline(text);
  if (tl) out.timeline = tl;
  const types = parseTypes(text);
  if (types.length) out.propertyTypes = types;
  const loan = parseLoan(text);
  if (loan !== undefined) out.needsLoan = loan;
  const locs = parseLocations(text, gazetteer);
  if (locs.length) out.locations = locs;
  return out;
}
