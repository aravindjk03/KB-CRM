import { describe, expect, it } from "vitest";
import { en } from "@/i18n/en";
import { hi } from "@/i18n/hi";
import { ta } from "@/i18n/ta";
import { makeT } from "@/i18n";

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe.each([
  ["Hindi", hi],
  ["Tamil", ta],
])("%s dictionary", (_name, dict) => {
  it("has every English key with a non-empty value", () => {
    for (const k of Object.keys(en)) expect(dict[k as keyof typeof en], k).toBeTruthy();
  });
  it("has no extra keys", () => {
    for (const k of Object.keys(dict)) expect(k in en, k).toBe(true);
  });
  it("keeps the same {placeholders} as English", () => {
    for (const k of Object.keys(en) as (keyof typeof en)[]) expect(placeholders(dict[k]), k).toEqual(placeholders(en[k]));
  });
  it("is actually translated (not copied English)", () => {
    const keys = Object.keys(en).filter((k) => !k.startsWith("lang.") && !/^(land\.api|lead\.whatsappApp|land\.trust3)$/.test(k)) as (keyof typeof en)[];
    const same = keys.filter((k) => dict[k] === en[k] && /[a-z]{4}/i.test(en[k]));
    expect(same).toEqual([]);
  });
});

describe("translator", () => {
  it("interpolates variables", () => expect(makeT(en)("nav.trialLeft", { n: 3 })).toBe("Free trial · 3 days left"));
  it("works in Tamil", () => expect(makeT(ta)("tasks.summary", { open: 2, overdue: 1 })).toBe("2 திறந்தவை · 1 தாமதமானவை"));
});
