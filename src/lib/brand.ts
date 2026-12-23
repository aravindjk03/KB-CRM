import type { CSSProperties } from "react";

/** The PropPulse default ("Ember" orange). Agencies may pick their own brand colour in Settings. */
export const DEFAULT_BRAND = "#c2410c";
const LEGACY_DEFAULTS = new Set(["#1d4ed8", DEFAULT_BRAND]);

function luminance(hex: string) {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}

/** WCAG contrast ratio of white text on the given colour. */
export function contrastOnWhite(hex: string) {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return 21;
  return 1.05 / (luminance(hex) + 0.05);
}

/**
 * CSS variables for an agency's custom brand colour (tints and hover shade derived from it).
 * The built-in theme (and the old blue default) use the tuned palette in globals.css, which also
 * has a dark-mode variant.
 */
export function brandStyle(color: string | null | undefined): CSSProperties | undefined {
  const c = (color ?? "").toLowerCase();
  if (!/^#[0-9a-f]{6}$/.test(c) || LEGACY_DEFAULTS.has(c)) return undefined;
  return {
    ["--brand" as string]: c,
    ["--brand-strong" as string]: `color-mix(in srgb, ${c} 78%, black)`,
    ["--accent" as string]: c,
    ["--brand-soft" as string]: `color-mix(in srgb, ${c} 7%, white)`,
    ["--brand-tint" as string]: `color-mix(in srgb, ${c} 16%, white)`,
    ["--ring" as string]: `color-mix(in srgb, ${c} 28%, transparent)`,
  };
}
