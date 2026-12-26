import { z } from "zod";
import { STAGES } from "./format";

/** Only http(s) URLs: blocks javascript:, data:, file: and similar schemes (stored-XSS / SSRF vectors). */
export const httpUrl = z
  .string()
  .trim()
  .max(2000)
  .url()
  // refinements also run when .url() has already failed, so this must not throw on "" or other non-URLs
  .refine((u) => URL.canParse(u) && /^https?:$/.test(new URL(u).protocol), "Only http(s) URLs are allowed");

export const stageEnum = z.enum(STAGES);

export function parseStage(v: string | null | undefined) {
  const r = stageEnum.safeParse(v);
  return r.success ? r.data : undefined;
}

export const strongPassword = z
  .string()
  .min(8)
  .max(200)
  .refine((p) => /[A-Za-z]/.test(p) && /\d/.test(p), "Password needs letters and numbers");
