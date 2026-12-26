import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { LEGAL_DOCS } from "@/app/legal/content";
import { clauseNumber, type Clause } from "@/app/legal/content/doc";
import { COMPANY, LEGAL_LINKS, LEGAL_VERSION } from "@/lib/company";
import { acceptedDocuments, needsAcceptance } from "@/lib/legal";
import { en } from "@/i18n/en";
import { hi } from "@/i18n/hi";
import { ta } from "@/i18n/ta";

const strings = (c: Clause): string[] => (typeof c === "string" ? [c] : "items" in c ? [c.text, ...c.items] : [c.text, ...c.table.head, ...c.table.rows.flat()]);
const textOf = (d: (typeof LEGAL_DOCS)[number]) => [d.title, d.description, ...d.summary, ...d.sections.flatMap((s) => [s.title, ...s.clauses.flatMap(strings)])];

describe("legal documents", () => {
  it("has a page for every link shown in the product", () => {
    expect(LEGAL_DOCS.map((d) => d.path).sort()).toEqual(LEGAL_LINKS.map((l) => l.href).sort());
    for (const d of LEGAL_DOCS) expect(existsSync(`src/app${d.path}/page.tsx`), d.path).toBe(true);
  });

  it.each(LEGAL_DOCS.map((d) => [d.path, d] as const))("%s: references resolve and tables are complete", (_path, doc) => {
    const ids = doc.sections.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const s of doc.sections) for (const c of s.clauses) if (typeof c !== "string" && "table" in c) for (const r of c.table.rows) expect(r).toHaveLength(c.table.head.length);
    for (const text of textOf(doc)) {
      for (const [, ref] of text.matchAll(/\[\[([\w.-]+)\]\]/g)) expect(clauseNumber(doc, ref)).toMatch(/^\d+(\.\d+)?$/);
      for (const [, href] of text.matchAll(/\]\((\/[^)]+)\)/g)) {
        const [path, anchor] = href.split("#");
        if (path === "/legal/licences/notices") continue;
        const target = LEGAL_DOCS.find((d) => d.path === path);
        expect(target, href).toBeDefined();
        if (anchor) expect(target!.sections.map((s) => s.id), href).toContain(anchor);
      }
    }
  });

  it("states no company fact that has not been given", () => {
    const all = LEGAL_DOCS.flatMap(textOf).join("\n");
    if (!COMPANY.cin) expect(all).not.toMatch(/\bCIN\b|Companies Act|incorporated/);
    if (!COMPANY.gstin) expect(all).not.toMatch(/GSTIN|registered for GST/);
    expect(all).not.toMatch(/\bnull\b|undefined/);
    const mails = [...`${all}\n${readFileSync("LICENSE", "utf8")}`.matchAll(/[\w.+-]+@[\w-]+\.[\w.]*\w/g)].map((m) => m[0]);
    expect(new Set(mails)).toEqual(new Set([COMPANY.email, COMPANY.grievanceEmail]));
  });

  it("keeps the package list in step with package-lock.json", () => {
    execFileSync("node", ["scripts/licences.mjs", "--check"], { stdio: "pipe" });
  });
});

describe("acceptance", () => {
  it.each(["OWNER", "ADMIN", "MANAGER", "AGENT", "TELECALLER"] as const)("%s: the record names exactly the documents beside the tick box", (role) => {
    const documents = acceptedDocuments({ role });
    expect(documents).toContain("terms");
    const names: Record<string, string> = { terms: "terms", dpa: "dpa", privacy: "privacy", aup: "acceptable-use" };
    for (const dict of [en, hi, ta]) {
      const text = dict[documents.includes("dpa") ? "auth.acceptTerms" : "legal.gateUser"];
      expect([...text.matchAll(/\{(\w+)\}/g)].map((m) => names[m[1]]).sort()).toEqual([...documents].sort());
    }
  });

  it("asks until the current version is accepted", () => {
    expect(needsAcceptance({ termsVersion: null })).toBe(true);
    expect(needsAcceptance({ termsVersion: "2020-01-01" })).toBe(true);
    expect(needsAcceptance({ termsVersion: LEGAL_VERSION })).toBe(false);
  });
});
