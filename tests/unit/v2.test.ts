import { afterEach, describe, expect, it } from "vitest";
import { extractRequirements, parseBudget, parseBedrooms } from "@/lib/ml/extract";
import { jaroWinkler, normalizeName, phonetic, predictNB, trainNB, transliterate } from "@/lib/ml/text";
import { seedDocs } from "@/lib/ml/intent";
import { explainLR, predictLR, trainLR } from "@/lib/ml/logreg";
import { duplicateScore, nameSimilarity, DUPLICATE_THRESHOLD } from "@/lib/ml/dupes";
import { answerRate, bestTimeFrom, type CallTimeModel } from "@/lib/ml/calltime";
import { heuristicRisk } from "@/lib/ml/noshow";
import { ciphertextVersion, currentKeyVersion, decrypt, encrypt } from "@/lib/crypto";
import { toCsv, type LeadExport } from "@/lib/privacy";

describe("A2 requirement extraction", () => {
  const g = ["Whitefield", "HSR Layout", "Adyar", "Anna Nagar"];
  it.each([
    ["3bhk flat in Whitefield under 1.2 cr, need home loan, urgent", { budgetMax: 12_000_000, bedrooms: 3, timeline: "immediate", needsLoan: true, locations: ["Whitefield"], propertyTypes: ["apartment"] }],
    ["2 bhk kiraya pe chahiye HSR Layout mein 35k tak", { budgetMax: 35_000, bedrooms: 2, intent: "rent", locations: ["HSR Layout"] }],
    ["Adyar-ல் 2 BHK வீடு வேண்டும், பட்ஜெட் 80 லட்சம்", { budgetMax: 8_000_000, bedrooms: 2, locations: ["Adyar"] }],
    ["मुझे 50-60 लाख में फ्लैट चाहिए, अगले महीने", { budgetMin: 5_000_000, budgetMax: 6_000_000, timeline: "1-3 months" }],
    ["budget above 2 crore villa", { budgetMin: 20_000_000, propertyTypes: ["villa"] }],
  ])("%s", (text, expected) => expect(extractRequirements(text, g)).toMatchObject(expected));
  it("handles plain rupee amounts and avoids false positives", () => {
    expect(parseBudget("budget ₹75,00,000")).toEqual({ budgetMax: 7_500_000 });
    expect(parseBudget("call me at 9876543210")).toEqual({});
    expect(parseBedrooms("I have 2 kids")).toBeUndefined();
  });
});

describe("A1 intent classifier", () => {
  const m = trainNB(seedDocs());
  it.each([
    ["Can I come see it on Sunday?", "wants_visit"],
    ["rate kitna hai bhai", "price_question"],
    ["sorry I already purchased elsewhere", "not_interested"],
    ["please call me at 7pm", "callback_request"],
    ["நாளை வர முடியாது, மாற்றலாமா", "reschedule"],
    ["हम रविवार को घर देखने आएँगे", "wants_visit"],
    ["is there covered parking", "other"],
  ])("%s → %s", (text, label) => expect(predictNB(m, text).label).toBe(label));
  it("is calibrated (not always 100% sure) and fast", () => {
    const t0 = performance.now();
    const p = predictNB(m, "maybe next week, not sure");
    expect(performance.now() - t0).toBeLessThan(20);
    expect(p.prob).toBeLessThan(0.99);
  });
});

describe("logistic regression", () => {
  it("learns a separable signal and explains it", () => {
    const rows = Array.from({ length: 200 }, (_, i) => ({ visits: i % 2, noise: (i * 7) % 3 }));
    const y = rows.map((r) => r.visits);
    const m = trainLR(rows, y);
    expect(predictLR(m, { visits: 1, noise: 0 })).toBeGreaterThan(0.8);
    expect(predictLR(m, { visits: 0, noise: 0 })).toBeLessThan(0.2);
    expect(m.metrics?.auc).toBeGreaterThan(0.95);
    expect(explainLR(m, { visits: 1, noise: 0 })[0].feature).toBe("visits");
  });
});

describe("A6 duplicate detection", () => {
  it("matches spelling, initials and script variants", () => {
    expect(nameSimilarity("Rahul Verma", "Rahul V.")).toBeGreaterThanOrEqual(0.9);
    expect(nameSimilarity("Mohammed Faisal", "Mohd Faisal")).toBeGreaterThanOrEqual(0.9);
    expect(nameSimilarity("राहुल वर्मा", "Rahul Verma")).toBeGreaterThanOrEqual(0.9);
    expect(nameSimilarity("Priya Nair", "Sneha Kapoor")).toBeLessThan(0.8);
  });
  it("needs more than a common first name", () => {
    const base = { organizationId: "o", createdAt: new Date(), locations: [] as string[] };
    const a = { ...base, id: "1", name: "Rahul Verma", email: null, phoneNormalized: "+919800011111" };
    expect(duplicateScore(a, { ...base, id: "2", name: "Rahul Sharma", email: null, phoneNormalized: "+919811122222" }).score).toBeLessThan(DUPLICATE_THRESHOLD);
    expect(duplicateScore(a, { ...base, id: "3", name: "Rahul V", email: null, phoneNormalized: "+918700011111" }).score).toBeGreaterThanOrEqual(DUPLICATE_THRESHOLD);
  });
  it("text helpers", () => {
    expect(transliterate("राहुल")).toContain("rahul".slice(0, 3));
    expect(normalizeName("Dr. Karthik  Raja")).toBe("karthik raja");
    expect(phonetic("Lakshmi")).toBe(phonetic("Laxmi"));
    expect(jaroWinkler("martha", "marhta")).toBeGreaterThan(0.95);
  });
});

describe("A5 best time to call", () => {
  const tz = "Asia/Kolkata";
  const model: CallTimeModel = { attempts: new Array(24).fill(10), answered: new Array(24).fill(2), total: 240 };
  model.answered[18] = 9; // leads answer at 6 pm
  const allowed = (h: number) => h >= 9 && h < 21;
  it("moves a retry to the hour leads actually answer", () => {
    const morning = new Date("2026-12-16T05:00:00Z"); // 10:30 IST
    const at = bestTimeFrom(model, morning, tz, allowed);
    expect(new Intl.DateTimeFormat("en-US", { hour: "numeric", hour12: false, timeZone: tz }).format(at)).toBe("18");
    expect(answerRate(model, 18)).toBeGreaterThan(answerRate(model, 10));
  });
  it("leaves timing unchanged without enough history", () => {
    const now = new Date();
    expect(bestTimeFrom({ ...model, total: 5 }, now, tz, allowed)).toBe(now);
    expect(bestTimeFrom(null, now, tz, allowed)).toBe(now);
  });
});

describe("A9 no-show heuristic", () => {
  it("raises risk for far-ahead unconfirmed bookings and prior no-shows", () => {
    const low = heuristicRisk({ booked_days_ahead: Math.log1p(1), confirmed: 1, lead_score: 0.8, prior_no_show: 0, referral: 1 });
    const high = heuristicRisk({ booked_days_ahead: Math.log1p(14), confirmed: 0, lead_score: 0.2, prior_no_show: 1, referral: 0 });
    expect(low).toBeLessThan(0.2);
    expect(high).toBeGreaterThanOrEqual(0.5);
  });
});

describe("encryption key rotation", () => {
  const saved = { keys: process.env.ENCRYPTION_KEYS, key: process.env.ENCRYPTION_KEY };
  afterEach(() => {
    process.env.ENCRYPTION_KEYS = saved.keys ?? "";
    process.env.ENCRYPTION_KEY = saved.key;
  });
  it("reads old data after a new key is added, writes with the newest key", () => {
    process.env.ENCRYPTION_KEYS = "";
    process.env.ENCRYPTION_KEY = "old-secret-old-secret-old-secret";
    const legacy = encrypt("twilio-token");
    expect(ciphertextVersion(legacy)).toBe(1);
    process.env.ENCRYPTION_KEYS = "v2:new-secret-new-secret-new-secret";
    expect(currentKeyVersion()).toBe(2);
    expect(decrypt(legacy)).toBe("twilio-token"); // old key still in the ring
    const fresh = encrypt("twilio-token");
    expect(fresh.startsWith("v2.")).toBe(true);
    expect(decrypt(fresh)).toBe("twilio-token");
  });
  it("reads pre-rotation values without a version prefix", () => {
    process.env.ENCRYPTION_KEYS = "";
    process.env.ENCRYPTION_KEY = "old-secret-old-secret-old-secret";
    const unprefixed = encrypt("x").replace(/^v1\./, "");
    expect(decrypt(unprefixed)).toBe("x");
  });
  it("refuses data encrypted with a key that was removed", () => {
    process.env.ENCRYPTION_KEYS = "v3:another-secret-another-secret";
    const c = encrypt("x");
    process.env.ENCRYPTION_KEYS = "v4:yet-another-secret-yet-another";
    process.env.ENCRYPTION_KEY = "";
    expect(() => decrypt(c)).toThrow(/No key/);
  });
});

describe("privacy CSV export", () => {
  it("is Excel-friendly and blocks formula injection", () => {
    const d = {
      exportedAt: "", agency: "A",
      profile: { name: "=HYPERLINK(\"evil\")", phone: "+91", notes: "line1\nline2, \"quoted\"" },
      messages: [{ at: "2026-01-01", channel: "WHATSAPP", direction: "INBOUND", body: "வணக்கம்" }], calls: [], visits: [], propertiesShared: [], activity: [], deals: [], documents: [],
    } as unknown as LeadExport;
    const csv = toCsv(d);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain(`'=HYPERLINK`);
    expect(csv).toContain('"line1\nline2, ""quoted"""');
    expect(csv).toContain("வணக்கம்");
  });
});
