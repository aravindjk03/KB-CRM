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
  const html = text
    .split("\n")
    .map((l) => l.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/(https?:\/\/\S+)/g, '<a href="$1">$1</a>'))
    .join("<br>");
  const info = await t.sendMail({ from: `${org.name} <${from}>`, to, subject, text, html });
  return info.messageId as string;
}
