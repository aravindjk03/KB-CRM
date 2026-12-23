import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DEFAULT_BRAND, brandStyle, contrastOnWhite } from "../../src/lib/brand";

describe("brand colours", () => {
  it("default brand passes WCAG AA for white button text", () => {
    expect(contrastOnWhite(DEFAULT_BRAND)).toBeGreaterThanOrEqual(4.5);
  });
  it("flags colours too light for white text", () => {
    expect(contrastOnWhite("#f97316")).toBeLessThan(4.5);
    expect(contrastOnWhite("#ffffff")).toBeCloseTo(1, 1);
  });
  it("only overrides the theme when an agency picked its own colour", () => {
    expect(brandStyle(DEFAULT_BRAND)).toBeUndefined();
    expect(brandStyle("#1D4ED8")).toBeUndefined();
    expect(brandStyle("#0f766e")).toMatchObject({ "--brand": "#0f766e" });
  });
  it("schema, stylesheet and code agree on the default", () => {
    expect(readFileSync("prisma/schema.prisma", "utf8")).toContain(`@default("${DEFAULT_BRAND}")`);
    expect(readFileSync("src/app/globals.css", "utf8")).toContain(`--brand: ${DEFAULT_BRAND};`);
  });
});
