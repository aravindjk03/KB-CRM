import { describe, expect, it } from "vitest";
import type { Lead, Property } from "@prisma/client";
import { normalizePhone } from "@/lib/phone";
import { looksLikeSpam, ruleScore } from "@/lib/scoring";
import { matchScore } from "@/lib/matching";
import { decrypt, encrypt, hmac, sha256 } from "@/lib/crypto";
import { isPrivateIp } from "@/lib/net";
import { httpUrl, parseStage, strongPassword } from "@/lib/validators";
import { escapeHtml, lineToHtml } from "@/lib/providers/email";
import { leadLang, phrase, speechFor, templateFor } from "@/lib/locale";
import { DEFAULT_SETTINGS, getSettings, localHour, nextContactWindow } from "@/lib/settings";
import { fill } from "@/lib/format";
import { propertyInput, propertyPatch } from "@/app/api/properties/schema";
import { sequenceInput, sequencePatch } from "@/app/api/sequences/schema";

const lead = (o: Partial<Lead> = {}) =>
  ({
    id: "l1", name: "Test", locations: [], propertyTypes: [], tags: [], intent: null, budgetMin: null, budgetMax: null,
    bedrooms: null, stage: "NEW", source: "website", heatScore: 0, doNotContact: false, language: null, ...o,
  }) as Lead;

const property = (o: Partial<Property> = {}) =>
  ({
    id: "p1", status: "AVAILABLE", listingType: "SALE", price: 10_000_000, locality: "Whitefield", city: "Bengaluru",
    propertyType: "apartment", bedrooms: 3, ...o,
  }) as Property;

describe("phone normalisation", () => {
  it("adds the default country code to 10-digit numbers", () => expect(normalizePhone("98765 43210")).toBe("+919876543210"));
  it("keeps explicit international numbers", () => expect(normalizePhone("+1 (415) 555-0123")).toBe("+14155550123"));
  it("handles 00 and trunk-0 prefixes", () => {
    expect(normalizePhone("0044 20 7946 0958")).toBe("+442079460958");
    expect(normalizePhone("09876543210")).toBe("+919876543210");
  });
  it("rejects garbage", () => {
    expect(normalizePhone("123")).toBeNull();
    expect(normalizePhone("")).toBeNull();
    expect(normalizePhone(null)).toBeNull();
  });
});

describe("lead scoring", () => {
  it("rewards complete, urgent, high-quality leads", () => {
    const hot = ruleScore(lead({ phoneNormalized: "+91x", budgetMax: 1, locations: ["a"], timeline: "immediate", source: "referral" }));
    const cold = ruleScore(lead({ source: "facebook", timeline: "exploring" }));
    expect(hot.score).toBeGreaterThan(60);
    expect(cold.score).toBeLessThan(20);
    expect(hot.reasons.join(" ")).toContain("buying immediately");
  });
  it("is clamped to 0..100", () => {
    expect(ruleScore(lead({ phoneNormalized: "x", email: "e", budgetMax: 1, locations: ["a"], bedrooms: 2, timeline: "now", source: "referral", heatScore: 99, stage: "BOOKED" })).score).toBeLessThanOrEqual(100);
    expect(ruleScore(lead({ stage: "CLOSED_LOST", doNotContact: true })).score).toBe(0);
  });
});

describe("spam detection", () => {
  it("flags placeholders, disposable emails and missing contact", () => {
    expect(looksLikeSpam({ name: "test test", phone: "9876543210" })).toBeTruthy();
    expect(looksLikeSpam({ name: "Ravi", email: "x@mailinator.com" })).toBe("disposable email");
    expect(looksLikeSpam({ name: "Ravi" })).toBe("no contact details");
    expect(looksLikeSpam({ name: "aaaaaaa", phone: "1" })).toBeTruthy();
  });
  it("accepts real-looking leads", () => expect(looksLikeSpam({ name: "Ravi Kumar", phone: "9876543210" })).toBeNull());
});

describe("property matching", () => {
  it("scores a perfect match 100", () => {
    expect(matchScore(lead({ intent: "buy", budgetMax: 12_000_000, locations: ["whitefield"], propertyTypes: ["apartment"], bedrooms: 3 }), property())).toBe(100);
  });
  it("never offers a rental to a buyer, or unavailable stock", () => {
    expect(matchScore(lead({ intent: "buy" }), property({ listingType: "RENT" }))).toBe(0);
    expect(matchScore(lead({ intent: "buy" }), property({ status: "SOLD" }))).toBe(0);
  });
  it("gives partial credit slightly over budget", () => {
    const s = matchScore(lead({ budgetMax: 9_500_000 }), property());
    expect(s).toBeGreaterThan(0);
    expect(s).toBeLessThan(100);
  });
  it("returns 0 when nothing is known about the lead", () => expect(matchScore(lead(), property())).toBe(0));
});

describe("encryption", () => {
  it("round-trips and uses a fresh IV each time", () => {
    const a = encrypt("secret-token");
    expect(a).not.toBe(encrypt("secret-token"));
    expect(decrypt(a)).toBe("secret-token");
  });
  it("detects tampering (GCM authentication)", () => {
    const buf = Buffer.from(encrypt("secret"), "base64");
    buf[buf.length - 1] ^= 1;
    expect(() => decrypt(buf.toString("base64"))).toThrow();
  });
  it("rejects truncated ciphertext / short tags", () => expect(() => decrypt(Buffer.alloc(20).toString("base64"))).toThrow());
  it("hashes deterministically", () => {
    expect(sha256("x")).toHaveLength(64);
    expect(hmac("k", "body")).toBe(hmac("k", "body"));
  });
});

describe("SSRF guard", () => {
  it.each(["127.0.0.1", "10.1.2.3", "172.16.0.1", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "::1", "fd00::1", "fe80::1", "::ffff:10.0.0.1"])(
    "blocks private address %s",
    (ip) => expect(isPrivateIp(ip)).toBe(true),
  );
  it.each(["8.8.8.8", "1.1.1.1", "2606:4700:4700::1111"])("allows public address %s", (ip) => expect(isPrivateIp(ip)).toBe(false));
});

describe("validators", () => {
  it("only accepts http(s) URLs", () => {
    expect(httpUrl.safeParse("https://example.com/a.jpg").success).toBe(true);
    for (const bad of ["javascript:alert(1)", "data:text/html,x", "file:///etc/passwd", "ftp://x.com"]) expect(httpUrl.safeParse(bad).success).toBe(false);
  });
  it("parses stages safely", () => {
    expect(parseStage("QUALIFIED")).toBe("QUALIFIED");
    expect(parseStage("BOGUS")).toBeUndefined();
    expect(parseStage(null)).toBeUndefined();
  });
  it("requires strong passwords", () => {
    expect(strongPassword.safeParse("short1").success).toBe(false);
    expect(strongPassword.safeParse("onlyletters").success).toBe(false);
    expect(strongPassword.safeParse("letters123").success).toBe(true);
  });
});

describe("email HTML rendering", () => {
  it("escapes markup", () => expect(escapeHtml(`<img src=x onerror="a">'`)).toBe("&lt;img src=x onerror=&quot;a&quot;&gt;&#39;"));
  it("links URLs without allowing attribute injection", () => {
    const html = lineToHtml(`Visit https://x.com/a" onmouseover="alert(1) now <b>`);
    expect(html).toContain('<a href="https://x.com/a">https://x.com/a</a>');
    expect(html).not.toContain('onmouseover="');
    expect(html).toContain("&lt;b&gt;");
  });
});

describe("partial updates never reset untouched fields (regression)", () => {
  it("property PATCH keeps only sent fields", () => expect(propertyPatch.parse({ price: 5 })).toEqual({ price: 5 }));
  it("property CREATE still applies defaults", () => {
    const p = propertyInput.parse({ title: "Flat", price: 1, locality: "A", city: "B" });
    expect(p).toMatchObject({ listingType: "SALE", status: "AVAILABLE", amenities: [], images: [] });
  });
  it("sequence PATCH doesn't re-activate a paused sequence", () => expect(sequencePatch.parse({ name: "x" })).toEqual({ name: "x" }));
  it("sequence CREATE defaults to active", () => expect(sequenceInput.parse({ name: "x", trigger: "manual", steps: [] }).active).toBe(true));
});

describe("customer languages", () => {
  it("detects the lead's language", () => {
    expect(leadLang({ language: "ta" })).toBe("ta");
    expect(leadLang({ language: "Hindi" })).toBe("hi");
    expect(leadLang({ language: "தமிழ்" })).toBe("ta");
    expect(leadLang({ language: null })).toBe("en");
  });
  it("uses built-in translations only while the agency kept the default template", () => {
    const org = { settings: {} };
    expect(templateFor(org, { language: "ta" }, "welcomeWhatsapp")).toContain("வணக்கம்");
    expect(templateFor(org, { language: "hi" }, "welcomeWhatsapp")).toContain("नमस्ते");
    expect(templateFor(org, { language: "en" }, "welcomeWhatsapp")).toBe(DEFAULT_SETTINGS.templates.welcomeWhatsapp);
    const custom = { settings: { templates: { welcomeWhatsapp: "Custom {{name}}" } } };
    expect(templateFor(custom, { language: "ta" }, "welcomeWhatsapp")).toBe("Custom {{name}}");
  });
  it("picks the right speech engine per language", () => {
    expect(speechFor({ settings: {} }, { language: "ta" })).toEqual({ callLanguage: "ta-IN", voice: "Google.ta-IN-Standard-A" });
    expect(speechFor({ settings: {} }, { language: "hi" }).callLanguage).toBe("hi-IN");
    expect(speechFor({ settings: {} }, { language: null }).callLanguage).toBe("en-IN");
  });
  it("fills call phrases", () => expect(phrase({ language: "hi" }, "outbound", { first: "Priya", agent: "Maya", agency: "X" })).toContain("Priya"));
});

describe("settings & quiet hours", () => {
  it("deep-merges stored settings over defaults", () => {
    const s = getSettings({ settings: { automation: { aiCallDelaySeconds: 5 } } } as never);
    expect(s.automation.aiCallDelaySeconds).toBe(5);
    expect(s.automation.welcomeWhatsapp).toBe(true);
  });
  it("pushes contact out of quiet hours (21:00–09:00)", () => {
    const org = { settings: {}, timezone: "Asia/Kolkata" };
    const night = new Date("2026-12-15T17:30:00Z"); // 23:00 IST
    const w = nextContactWindow(org as never, night);
    const h = localHour("Asia/Kolkata", w);
    expect(h).toBeGreaterThanOrEqual(9);
    expect(h).toBeLessThan(21);
    const day = new Date("2026-12-15T06:30:00Z"); // 12:00 IST
    expect(nextContactWindow(org as never, day)).toEqual(day);
  });
  it("fills templates", () => expect(fill("Hi {{name}} from {{agency}}{{missing}}", { name: "A", agency: "B" })).toBe("Hi A from B"));
});
