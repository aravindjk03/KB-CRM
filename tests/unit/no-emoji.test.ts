import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

/** Emojis and symbol characters look different on every device and are read out oddly: use a lucide icon or a word. */
const SYMBOL = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{25A0}-\u{25FF}\u{231A}-\u{23FF}\u{FE0F}]/gu;

it("has no emojis or symbol characters in src", () => {
  const src = join(__dirname, "../../src");
  const found: string[] = [];
  for (const f of readdirSync(src, { recursive: true, encoding: "utf8" })) {
    if (!/\.(tsx?|css|json|md|html|svg)$/.test(f)) continue;
    readFileSync(join(src, f), "utf8").split("\n").forEach((line, i) => {
      for (const c of line.match(SYMBOL) ?? []) found.push(`src/${f}:${i + 1} U+${c.codePointAt(0)!.toString(16).toUpperCase()}`);
    });
  }
  expect(found).toEqual([]);
});
