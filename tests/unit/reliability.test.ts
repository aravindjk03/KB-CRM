// Unit tests for the 23 Dec 2026 hardening: SSRF address checks, phone handling, visit-time
// validation, send-error classification, upload sniffing and budget parsing.
import { describe, expect, it } from "vitest";
import { expandV6, isPrivateIp } from "@/lib/net";
import { countryCodeFor, normalizePhone } from "@/lib/phone";
import { parseVisitTime } from "@/lib/voice";
import { isTransientSendError } from "@/lib/messaging";
import { ProviderNotConfigured } from "@/lib/providers/twilio";
import { safeFilename, sniff } from "@/lib/documents";
import { parseBudget } from "@/lib/ml/extract";
import { HttpError } from "@/lib/errors";

describe("SSRF: private address detection", () => {
  it.each([
    "127.0.0.1", "10.1.2.3", "172.16.0.1", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0",
    "::1", "::", "fe80::1", "fc00::1", "fd12:3456::1",
    "::ffff:127.0.0.1", "::ffff:7f00:1", "0:0:0:0:0:ffff:7f00:0001", // IPv4-mapped, any spelling
    "64:ff9b::a9fe:a9fe", // NAT64 → 169.254.169.254
    "2002:7f00:1::", // 6to4 of 127.0.0.1
    "2001:db8::1", "ff02::1", "not-an-ip",
  ])("%s is private", (ip) => expect(isPrivateIp(ip)).toBe(true));
  it.each(["8.8.8.8", "1.1.1.1", "2606:4700:4700::1111", "::ffff:8.8.8.8"])("%s is public", (ip) => expect(isPrivateIp(ip)).toBe(false));
  it("expands compressed IPv6", () => {
    expect(expandV6("::1")).toEqual([0, 0, 0, 0, 0, 0, 0, 1]);
    expect(expandV6("2001:db8::ff00:42:8329")).toEqual([0x2001, 0xdb8, 0, 0, 0, 0xff00, 0x42, 0x8329]);
    expect(expandV6("1::2::3")).toBeNull();
  });
});

describe("phone numbers", () => {
  it("picks the country code from settings, then timezone", () => {
    expect(countryCodeFor({ timezone: "Asia/Dubai" })).toBe("971");
    expect(countryCodeFor({ timezone: "Asia/Kolkata" })).toBe("91");
    expect(countryCodeFor({ timezone: "Asia/Kolkata", settings: { channels: { countryCode: "44" } } })).toBe("44");
  });
  it("normalises local numbers for the agency's country and strips extensions", () => {
    expect(normalizePhone("050 123 4567", "971")).toBe("+971501234567");
    expect(normalizePhone("98400 12345", "91")).toBe("+919840012345");
    expect(normalizePhone("+91 98400 12345 ext. 22", "91")).toBe("+919840012345");
    expect(normalizePhone("1 (415) 555-0100", "1")).toBe("+14155550100");
  });
});

describe("AI-booked site visits", () => {
  const now = new Date("2026-12-23T06:00:00Z"); // 11:30 IST
  it("reads a time without an offset in the agency's timezone", () => {
    const r = parseVisitTime("2026-12-24T11:00", "Asia/Kolkata", now);
    expect(r.ok && r.at.toISOString()).toBe("2026-12-24T05:30:00.000Z");
  });
  it("rejects past, far-future and night-time slots", () => {
    expect(parseVisitTime("2026-12-22T11:00", "Asia/Kolkata", now).ok).toBe(false);
    expect(parseVisitTime("2027-06-01T11:00", "Asia/Kolkata", now).ok).toBe(false);
    expect(parseVisitTime("2026-12-24T23:30", "Asia/Kolkata", now).ok).toBe(false);
    expect(parseVisitTime("tomorrow evening", "Asia/Kolkata", now).ok).toBe(false);
  });
});

describe("message retry classification", () => {
  it("retries outages and rate limits, not permanent rejections or missing setup", () => {
    expect(isTransientSendError({ status: 503 })).toBe(true);
    expect(isTransientSendError({ status: 429 })).toBe(true);
    expect(isTransientSendError({ code: "ECONNRESET" })).toBe(true);
    expect(isTransientSendError({ responseCode: 421 })).toBe(true);
    expect(isTransientSendError({ status: 400 })).toBe(false);
    expect(isTransientSendError({ responseCode: 550 })).toBe(false);
    expect(isTransientSendError(new ProviderNotConfigured("whatsapp"))).toBe(false);
  });
});

describe("document uploads", () => {
  const pdf = Buffer.from("%PDF-1.7\n...");
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
  it("accepts real files by content", () => {
    expect(sniff("agreement.PDF", pdf)).toBe("application/pdf");
    expect(sniff("plan.png", png)).toBe("image/png");
  });
  it("rejects disguised and dangerous files", () => {
    expect(() => sniff("agreement.pdf", Buffer.from("<html><script>alert(1)</script>"))).toThrow(HttpError);
    expect(() => sniff("page.html", Buffer.from("<html>"))).toThrow(HttpError);
    expect(() => sniff("logo.svg", Buffer.from("<svg onload=alert(1)>"))).toThrow(HttpError);
  });
  it("sanitises filenames", () => {
    expect(safeFilename("../../etc/passwd")).toBe(".._.._etc_passwd");
    expect(safeFilename('a"<b>.pdf')).toBe("ab.pdf");
    expect(safeFilename("   ")).toBe("document");
  });
});

describe("budget parsing (X12)", () => {
  it.each([
    ["budget 50 lakh to 1 crore", { budgetMin: 5_000_000, budgetMax: 10_000_000 }],
    ["plot 200 m from the metro", {}],
    ["around 1,5 cr", { budgetMax: 15_000_000 }],
    ["₹5m", { budgetMax: 5_000_000 }],
    ["500 cr", { budgetMax: 2_000_000_000 }],
  ])("%s", (text, expected) => expect(parseBudget(text)).toEqual(expected));
});
