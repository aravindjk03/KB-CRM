import { en, type Dict, type Key } from "./en";
import { hi } from "./hi";
import { ta } from "./ta";

export const LANGS = ["en", "hi", "ta"] as const;
export type Lang = (typeof LANGS)[number];
export const LANG_COOKIE = "pp_lang";
export const DICTS: Record<Lang, Dict> = { en, hi, ta };
export const LOCALE: Record<Lang, string> = { en: "en-IN", hi: "hi-IN", ta: "ta-IN" };
export type { Key, Dict };

export function isLang(v: unknown): v is Lang {
  return typeof v === "string" && (LANGS as readonly string[]).includes(v);
}

export type T = (key: Key, vars?: Record<string, string | number>) => string;

export function makeT(dict: Dict): T {
  return (key, vars) => {
    const s = dict[key] ?? en[key] ?? key;
    return vars ? s.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? "")) : s;
  };
}
