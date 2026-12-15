import nodemailer, { type Transporter } from "nodemailer";
import type { Organization } from "@prisma/client";
import { getChannels, getSecrets } from "../settings";
import { ProviderNotConfigured } from "./twilio";

const transports = new Map<string, Transporter>();

export function emailConfigured(org: Pick<Organization, "secrets" | "settings">) {
  return Boolean(getSecrets(org).smtpUrl && getChannels(org).emailFrom);
}

export async function sendEmail(org: Organization, to: string, subject: string, text: string) {
  const url = getSecrets(org).smtpUrl;
  const from = getChannels(org).emailFrom;
  if (!url || !from) throw new ProviderNotConfigured("Email (SMTP) is not configured");
  let t = transports.get(url);
  if (!t) {
    t = nodemailer.createTransport(url);
    transports.set(url, t);
  }
  const html = text.split("\n").map(lineToHtml).join("<br>");
  const info = await t.sendMail({ from: `${org.name} <${from}>`, to, subject, text, html });
  return info.messageId as string;
}

export function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

/** Escapes a plain-text line and turns http(s) URLs into links without allowing attribute injection. */
export function lineToHtml(line: string) {
  const out: string[] = [];
  let last = 0;
  for (const m of line.matchAll(/https?:\/\/[^\s<>"']+/g)) {
    out.push(escapeHtml(line.slice(last, m.index)));
    const url = escapeHtml(m[0]);
    out.push(`<a href="${url}">${url}</a>`);
    last = m.index! + m[0].length;
  }
  out.push(escapeHtml(line.slice(last)));
  return out.join("");
}
