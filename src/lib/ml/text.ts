/** Text features that work across English, Hinglish, Hindi (Devanagari) and Tamil without any language model. */

export function normalize(text: string): string {
  return text
    .normalize("NFC")
    .toLowerCase()
    .replace(/[​-‍]/g, "")
    .replace(/[^\p{L}\p{M}\p{N}\s₹]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Word tokens + character 3/4-grams (robust to spelling variants like "kiraya/kiraaya", "visit/visitt"). */
export function features(text: string): string[] {
  const words = normalize(text).split(" ").filter(Boolean);
  const out: string[] = [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    out.push(`w:${w}`);
    if (i > 0) out.push(`b:${words[i - 1]}_${w}`);
    const padded = `<${w}>`;
    const chars = Array.from(padded);
    for (const n of [3, 4]) for (let j = 0; j + n <= chars.length; j++) out.push(`c${n}:${chars.slice(j, j + n).join("")}`);
  }
  return out;
}

/** Feature hashing keeps every model small (fixed number of buckets) and avoids storing raw customer text. */
export function hashFeature(f: string, buckets = 1 << 15): number {
  let h = 2166136261;
  for (let i = 0; i < f.length; i++) {
    h ^= f.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % buckets;
}

export type NBModel = {
  type: "nb";
  buckets: number;
  alpha: number;
  labels: string[];
  docCounts: Record<string, number>;
  totals: Record<string, number>;
  counts: Record<string, Record<number, number>>; // sparse
};

/** Multinomial Naive Bayes over hashed features: trains in milliseconds, predicts in microseconds. */
export function trainNB(docs: { text: string; label: string }[], opts: { buckets?: number; alpha?: number } = {}): NBModel {
  const buckets = opts.buckets ?? 1 << 15;
  const m: NBModel = { type: "nb", buckets, alpha: opts.alpha ?? 0.3, labels: [], docCounts: {}, totals: {}, counts: {} };
  for (const d of docs) {
    if (!m.counts[d.label]) {
      m.labels.push(d.label);
      m.counts[d.label] = {};
      m.totals[d.label] = 0;
      m.docCounts[d.label] = 0;
    }
    m.docCounts[d.label]++;
    for (const f of features(d.text)) {
      const b = hashFeature(f, buckets);
      m.counts[d.label][b] = (m.counts[d.label][b] ?? 0) + 1;
      m.totals[d.label]++;
    }
  }
  return m;
}

export function predictNB(m: NBModel, text: string): { label: string; prob: number; probs: Record<string, number> } {
  const feats = features(text).map((f) => hashFeature(f, m.buckets));
  const nDocs = Object.values(m.docCounts).reduce((a, b) => a + b, 0);
  const logp: Record<string, number> = {};
  for (const l of m.labels) {
    let lp = Math.log(m.docCounts[l] / nDocs);
    const denom = m.totals[l] + m.alpha * m.buckets;
    for (const b of feats) lp += Math.log(((m.counts[l][b] ?? 0) + m.alpha) / denom);
    logp[l] = lp;
  }
  // Naive Bayes treats correlated n-grams as independent and becomes overconfident;
  // temperature-scale by feature count so probabilities are usable as "act only when sure" thresholds.
  const temp = Math.max(1, feats.length / 6);
  const max = Math.max(...Object.values(logp));
  const exp = Object.fromEntries(Object.entries(logp).map(([l, v]) => [l, Math.exp((v - max) / temp)]));
  const sum = Object.values(exp).reduce((a, b) => a + b, 0);
  const probs = Object.fromEntries(Object.entries(exp).map(([l, v]) => [l, v / sum]));
  const label = Object.entries(probs).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "other";
  return { label, prob: probs[label] ?? 0, probs };
}

// ---------------------------------------------------------------- string similarity (A6)

export function jaroWinkler(a: string, b: string): number {
  if (a === b) return 1;
  if (!a.length || !b.length) return 0;
  const range = Math.max(0, Math.floor(Math.max(a.length, b.length) / 2) - 1);
  const am = new Array(a.length).fill(false);
  const bm = new Array(b.length).fill(false);
  let matches = 0;
  for (let i = 0; i < a.length; i++) {
    for (let j = Math.max(0, i - range); j < Math.min(b.length, i + range + 1); j++) {
      if (bm[j] || a[i] !== b[j]) continue;
      am[i] = bm[j] = true;
      matches++;
      break;
    }
  }
  if (!matches) return 0;
  let t = 0;
  let k = 0;
  for (let i = 0; i < a.length; i++) {
    if (!am[i]) continue;
    while (!bm[k]) k++;
    if (a[i] !== b[k]) t++;
    k++;
  }
  const jaro = (matches / a.length + matches / b.length + (matches - t / 2) / matches) / 3;
  let prefix = 0;
  while (prefix < 4 && a[prefix] && a[prefix] === b[prefix]) prefix++;
  return jaro + prefix * 0.1 * (1 - jaro);
}

const DEVANAGARI: Record<string, string> = {
  अ: "a", आ: "aa", इ: "i", ई: "ee", उ: "u", ऊ: "oo", ए: "e", ऐ: "ai", ओ: "o", औ: "au", क: "ka", ख: "kha", ग: "ga", घ: "gha", च: "cha", छ: "chha", ज: "ja", झ: "jha", ट: "ta", ठ: "tha", ड: "da", ढ: "dha", ण: "na", त: "ta", थ: "tha", द: "da", ध: "dha", न: "na", प: "pa", फ: "pha", ब: "ba", भ: "bha", म: "ma", य: "ya", र: "ra", ल: "la", व: "va", श: "sha", ष: "sha", स: "sa", ह: "ha", "ा": "a", "ि": "i", "ी": "ee", "ु": "u", "ू": "oo", "े": "e", "ै": "ai", "ो": "o", "ौ": "au", "ं": "n", "ँ": "n", "्": "", "़": "",
};
const TAMIL: Record<string, string> = {
  அ: "a", ஆ: "aa", இ: "i", ஈ: "ee", உ: "u", ஊ: "oo", எ: "e", ஏ: "e", ஐ: "ai", ஒ: "o", ஓ: "o", க: "ka", ங: "nga", ச: "sa", ஞ: "nya", ட: "da", ண: "na", த: "tha", ந: "na", ப: "pa", ம: "ma", ய: "ya", ர: "ra", ல: "la", வ: "va", ழ: "zha", ள: "la", ற: "ra", ன: "na", ஜ: "ja", ஷ: "sha", ஸ: "sa", ஹ: "ha", "ா": "a", "ி": "i", "ீ": "ee", "ு": "u", "ூ": "oo", "ெ": "e", "ே": "e", "ை": "ai", "ொ": "o", "ோ": "o", "்": "",
};

/** Rough transliteration so "राहुल" / "ராகுல்" / "Rahul" can be compared. Inherent vowels are dropped before a virama/matra. */
export function transliterate(s: string): string {
  let out = "";
  const chars = Array.from(s.normalize("NFC"));
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i];
    const map = DEVANAGARI[c] !== undefined ? DEVANAGARI : TAMIL[c] !== undefined ? TAMIL : null;
    if (!map) {
      out += c;
      continue;
    }
    let v = map[c];
    const next = chars[i + 1];
    // consonant followed by a vowel sign or virama: drop its inherent "a"
    if (v.length > 1 && v.endsWith("a") && next && (map[next] !== undefined) && /[ा-्ா-்]/.test(next)) v = v.slice(0, -1);
    out += v;
  }
  return out;
}

const TITLES = /\b(mr|mrs|ms|miss|dr|shri|sri|smt|kumari|thiru|thirumathi|sir|madam|ji)\b\.?/g;

export function normalizeName(name: string): string {
  return transliterate(name)
    .toLowerCase()
    .replace(TITLES, " ")
    .replace(/[^a-z\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Indian-name-aware phonetic key: collapses spelling variants (Mohd/Mohammed, Lakshmi/Laxmi, Karthik/Kartik). */
export function phonetic(word: string): string {
  return word
    .toLowerCase()
    .replace(/mohd|mohamm?[ae]d|muhamm?[ae]d/g, "mhmd")
    .replace(/ksh|x/g, "ks")
    .replace(/(th|dh)/g, "t")
    .replace(/(bh)/g, "b")
    .replace(/(ph|f)/g, "p")
    .replace(/(kh|gh|q|c(?!h))/g, "k")
    .replace(/(sh|zh|z)/g, "s")
    .replace(/(chh|ch)/g, "c")
    .replace(/w/g, "v")
    .replace(/[aeiouyh]/g, "")
    .replace(/(.)\1+/g, "$1");
}
