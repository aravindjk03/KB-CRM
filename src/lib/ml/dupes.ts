/** A6 — Fuzzy duplicate finder: different numbers/emails, same person (e.g. "Rahul Verma" / "Rahul V." / "राहुल वर्मा"). */
import type { Lead } from "@prisma/client";
import { db } from "../db";
import { jaroWinkler, normalizeName, phonetic } from "./text";

type L = Pick<Lead, "id" | "name" | "email" | "phoneNormalized" | "locations" | "organizationId" | "createdAt">;

export function nameSimilarity(a: string, b: string) {
  const na = normalizeName(a);
  const nb = normalizeName(b);
  if (!na || !nb) return 0;
  const sorted = (s: string) => s.split(" ").sort().join(" ");
  const ta = na.split(" ");
  const tb = nb.split(" ");
  // "Rahul V." vs "Rahul Verma": initial matches surname
  const initials = ta.length === tb.length && ta.every((t, i) => t === tb[i] || (t.length === 1 && tb[i].startsWith(t)) || (tb[i].length === 1 && t.startsWith(tb[i])));
  const phon = ta.map(phonetic).join(" ") === tb.map(phonetic).join(" ");
  return Math.max(jaroWinkler(na, nb), jaroWinkler(sorted(na), sorted(nb)), initials ? 0.93 : 0, phon ? 0.95 : 0);
}

export function duplicateScore(a: L, b: L): { score: number; reasons: string[] } {
  const reasons: string[] = [];
  const ns = nameSimilarity(a.name, b.name);
  if (ns < 0.85) return { score: 0, reasons };
  reasons.push(`similar name (${Math.round(ns * 100)}%)`);
  let score = ns * 0.7;
  const pa = a.phoneNormalized?.slice(-6);
  const pb = b.phoneNormalized?.slice(-6);
  if (pa && pb && pa === pb) {
    score += 0.25;
    reasons.push("same last 6 phone digits");
  }
  const ea = a.email?.split("@")[0];
  const eb = b.email?.split("@")[0];
  if (ea && eb && jaroWinkler(ea, eb) > 0.9) {
    score += 0.2;
    reasons.push("similar email");
  }
  if (a.locations.some((x) => b.locations.map((y) => y.toLowerCase()).includes(x.toLowerCase()))) {
    score += 0.1;
    reasons.push("same preferred area");
  }
  return { score: Math.min(1, score), reasons };
}

export const DUPLICATE_THRESHOLD = 0.75;

function blockKey(name: string) {
  const first = normalizeName(name).split(" ")[0] ?? "";
  return phonetic(first).slice(0, 3);
}

async function record(organizationId: string, a: L, b: L, score: number, reasons: string[]) {
  const [x, y] = a.createdAt <= b.createdAt ? [a, b] : [b, a]; // older lead first (merge target)
  // not an upsert: two jobs checking similar new leads at the same moment would collide on the unique pair
  await db.duplicateSuggestion.createMany({ data: [{ organizationId, leadAId: x.id, leadBId: y.id, score, reasons }], skipDuplicates: true });
}

const SELECT = { id: true, name: true, email: true, phoneNormalized: true, locations: true, organizationId: true, createdAt: true } as const;

/** Check one (new) lead against others in the same phonetic block. */
export async function findDuplicatesFor(lead: L) {
  const key = blockKey(lead.name);
  if (!key) return 0;
  const candidates = await db.lead.findMany({ where: { organizationId: lead.organizationId, id: { not: lead.id }, isSpam: false, anonymizedAt: null }, select: SELECT, take: 20000 });
  let n = 0;
  for (const c of candidates) {
    if (blockKey(c.name) !== key) continue;
    const { score, reasons } = duplicateScore(lead, c);
    if (score >= DUPLICATE_THRESHOLD) {
      await record(lead.organizationId, lead, c, score, reasons);
      n++;
    }
  }
  return n;
}

/** Nightly full scan using phonetic blocking (avoids comparing every pair). */
export async function scanDuplicates(organizationId: string) {
  const leads = await db.lead.findMany({ where: { organizationId, isSpam: false, anonymizedAt: null }, select: SELECT, take: 50000 });
  const blocks = new Map<string, L[]>();
  for (const l of leads) {
    const k = blockKey(l.name);
    if (!k) continue;
    const block = blocks.get(k);
    if (block) block.push(l);
    else blocks.set(k, [l]);
  }
  let found = 0;
  for (const group of blocks.values()) {
    if (group.length > 400) continue; // pathological block; skip rather than slow the worker
    for (let i = 0; i < group.length; i++)
      for (let j = i + 1; j < group.length; j++) {
        const { score, reasons } = duplicateScore(group[i], group[j]);
        if (score >= DUPLICATE_THRESHOLD) {
          await record(organizationId, group[i], group[j], score, reasons);
          found++;
        }
      }
  }
  return found;
}
