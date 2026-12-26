import { randomInt } from "crypto";
/**
 * Data-subject rights (India DPDP Act 2023 / EU GDPR):
 *  - export: everything we hold about a customer, as PDF or CSV
 *  - delete: anonymise personal data while keeping anonymous deal statistics
 *  - legal hold: booked/won deals keep records for `legalHoldYears`, then are anonymised automatically
 *  - retention: per-agency automatic clean-up of old personal data
 * Every action is written to the audit log.
 */
import fs from "fs";
import path from "path";
import PDFDocument from "pdfkit";
import type { Lead, Organization } from "@prisma/client";
import { db } from "./db";
import { audit, type Actor } from "./audit";
import { getSettings } from "./settings";
import { CLEARED_CALL, clearPersonalData, queueRecordingDeletion, type RecordingOutcome } from "./erase";
import { sha256 } from "./crypto";
import { countryCodeFor, normalizePhone } from "./phone";

// ---------------------------------------------------------------- export

export async function collectLeadData(organizationId: string, leadId: string) {
  const lead = await db.lead.findFirst({
    where: { id: leadId, organizationId },
    include: {
      activities: { orderBy: { createdAt: "asc" } },
      messages: { orderBy: { createdAt: "asc" } },
      calls: { orderBy: { createdAt: "asc" } },
      visits: { orderBy: { scheduledAt: "asc" }, include: { property: { select: { title: true, locality: true, city: true } } } },
      interests: { include: { property: { select: { title: true, locality: true, city: true, price: true } } } },
      tasks: true,
      deals: { orderBy: { createdAt: "asc" }, include: { payments: { orderBy: { createdAt: "asc" } }, property: { select: { title: true } } } },
      documents: { orderBy: { createdAt: "asc" }, select: { filename: true, kind: true, size: true, createdAt: true } },
      assignedTo: { select: { name: true } },
      organization: { select: { name: true } },
    },
  });
  if (!lead) return null;
  return {
    exportedAt: new Date().toISOString(),
    agency: lead.organization.name,
    profile: {
      name: lead.name,
      phone: lead.phoneNormalized ?? lead.phone,
      email: lead.email,
      source: lead.source,
      stage: lead.stage,
      intent: lead.intent,
      budgetMin: lead.budgetMin,
      budgetMax: lead.budgetMax,
      locations: lead.locations,
      propertyTypes: lead.propertyTypes,
      bedrooms: lead.bedrooms,
      timeline: lead.timeline,
      needsLoan: lead.needsLoan,
      language: lead.language,
      notes: lead.notes,
      consent: { call: lead.consentCall, whatsapp: lead.consentWhatsapp, sms: lead.consentSms, email: lead.consentEmail, doNotContact: lead.doNotContact },
      assignedAgent: lead.assignedTo?.name ?? null,
      createdAt: lead.createdAt.toISOString(),
    },
    messages: lead.messages.map((m) => ({ at: m.createdAt.toISOString(), channel: m.channel, direction: m.direction, body: m.body })),
    calls: lead.calls.map((c) => ({ at: c.createdAt.toISOString(), direction: c.direction, type: c.mode, durationSec: c.durationSec, summary: c.summary, transcript: c.transcript })),
    visits: lead.visits.map((v) => ({ at: v.scheduledAt.toISOString(), status: v.status, property: v.property ? `${v.property.title}, ${v.property.locality}` : null, rating: v.rating, feedback: v.feedback })),
    propertiesShared: lead.interests.map((i) => ({ property: `${i.property.title}, ${i.property.locality}`, status: i.status })),
    activity: lead.activities.map((a) => ({ at: a.createdAt.toISOString(), event: a.title, detail: a.body })),
    deals: lead.deals.map((d) => ({
      at: d.createdAt.toISOString(),
      title: d.title,
      property: d.property?.title ?? null,
      stage: d.stage,
      value: d.value,
      payments: d.payments.map((p) => ({ label: p.label, amount: p.amount, dueDate: p.dueDate?.toISOString().slice(0, 10) ?? null, paidAt: p.paidAt?.toISOString().slice(0, 10) ?? null, reference: p.reference })),
    })),
    // the files themselves are available from the agency on request; the export lists what is held
    documents: lead.documents.map((f) => ({ at: f.createdAt.toISOString(), filename: f.filename, kind: f.kind, sizeKb: Math.ceil(f.size / 1024) })),
  };
}

export type LeadExport = NonNullable<Awaited<ReturnType<typeof collectLeadData>>>;

export function csvCell(v: unknown) {
  let s = v === null || v === undefined ? "" : typeof v === "object" ? JSON.stringify(v) : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // spreadsheet formula injection guard
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** One CSV with a `section` column so it opens cleanly in Excel / Google Sheets. */
export function toCsv(d: LeadExport): string {
  const rows: unknown[][] = [["section", "date", "field_or_type", "detail_1", "detail_2"]];
  for (const [k, v] of Object.entries(d.profile)) rows.push(["profile", "", k, v, ""]);
  for (const m of d.messages) rows.push(["message", m.at, `${m.channel} ${m.direction}`, m.body, ""]);
  for (const c of d.calls) rows.push(["call", c.at, `${c.type} ${c.direction}`, c.summary, c.durationSec]);
  for (const v of d.visits) rows.push(["site_visit", v.at, v.status, v.property, v.feedback]);
  for (const p of d.propertiesShared) rows.push(["property_shared", "", p.status, p.property, ""]);
  for (const a of d.activity) rows.push(["activity", a.at, a.event, a.detail, ""]);
  for (const x of d.deals) {
    rows.push(["deal", x.at, x.stage, x.title, x.value]);
    for (const p of x.payments) rows.push(["deal_payment", p.paidAt ?? p.dueDate ?? "", p.paidAt ? "received" : "due", p.label, p.amount]);
  }
  for (const f of d.documents) rows.push(["document", f.at, f.kind, f.filename, `${f.sizeKb} KB`]);
  return "﻿" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n"); // BOM so Excel reads Hindi/Tamil correctly
}

const FONT_DIR = path.join(process.cwd(), "node_modules", "@fontsource");
const FONTS = {
  latin: path.join(FONT_DIR, "noto-sans/files/noto-sans-latin-400-normal.woff"),
  latinBold: path.join(FONT_DIR, "noto-sans/files/noto-sans-latin-700-normal.woff"),
  deva: path.join(FONT_DIR, "noto-sans-devanagari/files/noto-sans-devanagari-devanagari-400-normal.woff"),
  tamil: path.join(FONT_DIR, "noto-sans-tamil/files/noto-sans-tamil-tamil-400-normal.woff"),
};

/** Splits text into runs per script so each run uses a font that has its glyphs (with proper Indic shaping). */
function runs(text: string): { font: "latin" | "deva" | "tamil"; text: string }[] {
  const out: { font: "latin" | "deva" | "tamil"; text: string }[] = [];
  for (const ch of Array.from(text)) {
    const cp = ch.codePointAt(0)!;
    const font = (cp >= 0x0900 && cp <= 0x097f) || cp === 0x20b9 ? "deva" : cp >= 0x0b80 && cp <= 0x0bff ? "tamil" : "latin";
    // keep spaces/punctuation inside the current Indic run so shaping isn't broken mid-word
    const last = out[out.length - 1];
    if (last && (last.font === font || (font === "latin" && /\s/.test(ch) && last.font !== "latin"))) last.text += ch;
    else out.push({ font, text: ch });
  }
  return out;
}

export async function toPdf(d: LeadExport): Promise<Buffer> {
  const doc = new PDFDocument({ size: "A4", margin: 50, info: { Title: `Personal data export — ${d.profile.name}`, Author: d.agency } });
  doc.registerFont("latin", fs.readFileSync(FONTS.latin));
  doc.registerFont("bold", fs.readFileSync(fs.existsSync(FONTS.latinBold) ? FONTS.latinBold : FONTS.latin));
  doc.registerFont("deva", fs.readFileSync(FONTS.deva));
  doc.registerFont("tamil", fs.readFileSync(FONTS.tamil));
  const chunks: Buffer[] = [];
  doc.on("data", (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((r) => doc.on("end", () => r(Buffer.concat(chunks))));

  const write = (text: string, size = 10, color = "#0f1b2d") => {
    const parts = runs(text || "—");
    doc.fontSize(size).fillColor(color);
    parts.forEach((p, i) => doc.font(p.font).text(p.text, { continued: i < parts.length - 1 }));
  };
  const heading = (t: string) => {
    doc.moveDown(0.8).font("bold").fontSize(13).fillColor("#c2410c").text(t);
    doc.moveTo(doc.x, doc.y + 2).lineTo(545, doc.y + 2).strokeColor("#e3e8f0").stroke().moveDown(0.4);
  };

  doc.font("bold").fontSize(18).fillColor("#1c1917").text("Personal data export");
  write(`${d.agency} · generated ${new Date(d.exportedAt).toUTCString()}`, 9, "#5b6b82");
  write("This document contains all personal data we hold about you, provided under your right to access (DPDP Act 2023 / GDPR Art. 15).", 9, "#5b6b82");

  heading("Profile");
  for (const [k, v] of Object.entries(d.profile)) write(`${k}: ${typeof v === "object" && v !== null ? JSON.stringify(v) : (v ?? "—")}`);
  heading(`Messages (${d.messages.length})`);
  for (const m of d.messages) write(`${m.at.slice(0, 16).replace("T", " ")} · ${m.channel} ${m.direction.toLowerCase()}: ${m.body}`);
  heading(`Calls (${d.calls.length})`);
  for (const c of d.calls) write(`${c.at.slice(0, 16).replace("T", " ")} · ${c.type} ${c.direction.toLowerCase()} · ${c.durationSec ?? 0}s${c.summary ? ` — ${c.summary}` : ""}`);
  heading(`Site visits (${d.visits.length})`);
  for (const v of d.visits) write(`${v.at.slice(0, 16).replace("T", " ")} · ${v.status} · ${v.property ?? "consultation"}${v.rating ? ` · rated ${v.rating}/5` : ""}${v.feedback ? ` — ${v.feedback}` : ""}`);
  heading(`Properties shared (${d.propertiesShared.length})`);
  for (const p of d.propertiesShared) write(`${p.property} (${p.status})`);
  heading(`Deals (${d.deals.length})`);
  for (const x of d.deals) {
    write(`${x.at.slice(0, 10)} · ${x.title}${x.property ? ` (${x.property})` : ""} · ${x.stage} · ${x.value}`);
    for (const p of x.payments) write(`    ${p.label}: ${p.amount} · ${p.paidAt ? `received ${p.paidAt}` : `due ${p.dueDate ?? "—"}`}${p.reference ? ` · ref ${p.reference}` : ""}`, 9);
  }
  heading(`Documents held (${d.documents.length})`);
  for (const f of d.documents) write(`${f.at.slice(0, 10)} · ${f.kind} · ${f.filename} (${f.sizeKb} KB)`, 9);
  heading(`Activity history (${d.activity.length})`);
  for (const a of d.activity) write(`${a.at.slice(0, 16).replace("T", " ")} · ${a.event}${a.detail ? ` — ${a.detail}` : ""}`, 9);
  doc.end();
  return done;
}

export async function exportLead(org: Organization, leadId: string, format: "pdf" | "csv", actor: Actor, ip?: string | null) {
  const data = await collectLeadData(org.id, leadId);
  if (!data) return null;
  const body = format === "pdf" ? await toPdf(data) : Buffer.from(toCsv(data), "utf8");
  await audit(org.id, actor, "privacy.export", { type: "lead", id: leadId }, { format }, ip);
  const safe = data.profile.name.replace(/[^\p{L}\p{N}]+/gu, "-").slice(0, 40) || "customer";
  return { body, filename: `personal-data-${safe}.${format}`, contentType: format === "pdf" ? "application/pdf" : "text/csv; charset=utf-8" };
}

// ---------------------------------------------------------------- delete / anonymise

export function legalHoldUntil(org: Pick<Organization, "settings">, lead: Pick<Lead, "stage" | "updatedAt" | "legalHoldUntil" | "closedAt">): Date | null {
  if (lead.legalHoldUntil) return lead.legalHoldUntil;
  if (lead.stage !== "BOOKED" && lead.stage !== "CLOSED_WON") return null;
  // anchored to the close date; a background update (rescore, message) must not push the hold forward
  const years = getSettings(org).retention.legalHoldYears;
  const d = new Date(lead.closedAt ?? lead.updatedAt);
  d.setFullYear(d.getFullYear() + years);
  return d;
}

/**
 * Removes personal data but keeps the anonymous business record (stage, deal value, source, dates)
 * so reports stay correct. Irreversible.
 */
export async function anonymizeLead(organizationId: string, leadId: string, actor: Actor, reason: string, ip?: string | null) {
  const lead = await db.lead.findFirst({ where: { id: leadId, organizationId }, include: { organization: true } });
  if (!lead || lead.anonymizedAt) return false;
  const { organization, ...row } = lead;
  const recordings = await db.$transaction((tx) => clearPersonalData(tx, organization, row, `Deleted customer #${lead.id.slice(-6)}`), { timeout: 60_000, maxWait: 15_000 });
  await audit(organizationId, actor, "privacy.anonymize", { type: "lead", id: lead.id }, { reason, ...recordingMeta(recordings) }, ip);
  return true;
}

/** For the audit log. Recordings of a disconnected Twilio account can only be deleted by the agency, in that account. */
function recordingMeta(r: RecordingOutcome) {
  return { recordingsQueuedForDeletion: r.queued, ...(r.notDeletable ? { recordingsLeftInTwilio: r.notDeletable, recordingsLeftBecause: "Twilio is not connected" } : {}) };
}

/** Delete request: anonymise now, or schedule it for when the legal hold ends. */
export async function requestDeletion(org: Organization, leadId: string, actor: Actor, channel: "admin" | "self_service", ip?: string | null) {
  const lead = await db.lead.findFirst({ where: { id: leadId, organizationId: org.id } });
  if (!lead) return null;
  const hold = legalHoldUntil(org, lead);
  if (hold && hold > new Date()) {
    await db.lead.update({ where: { id: lead.id }, data: { legalHoldUntil: hold, doNotContact: true, consentCall: false, consentWhatsapp: false, consentSms: false, consentEmail: false } });
    const req = await db.dataRequest.create({ data: { organizationId: org.id, leadId, type: "delete", channel, status: "on_hold", scheduledFor: hold } });
    await audit(org.id, actor, "privacy.delete_on_hold", { type: "lead", id: lead.id }, { until: hold.toISOString(), requestId: req.id }, ip);
    return { status: "on_hold" as const, until: hold };
  }
  await anonymizeLead(org.id, leadId, actor, channel === "self_service" ? "customer request (verified)" : "customer request via agency", ip);
  await db.dataRequest.create({ data: { organizationId: org.id, leadId, type: "delete", channel, status: "completed", completedAt: new Date() } });
  return { status: "completed" as const };
}

// ---------------------------------------------------------------- self-service verification

export function otpCode() {
  return String(randomInt(100000, 1000000)); // CSPRNG, not Math.random
}

/** Finds the customer's record by phone or email (most recent first). */
export async function findLeadByContact(organizationId: string, contact: string) {
  const c = contact.trim();
  const phone = c.includes("@") ? null : normalizePhone(c, countryCodeFor((await db.organization.findUnique({ where: { id: organizationId }, select: { timezone: true, settings: true } })) ?? {}));
  const email = c.includes("@") ? c.toLowerCase() : null;
  if (!phone && !email) return null;
  return db.lead.findFirst({ where: { organizationId, anonymizedAt: null, ...(phone ? { phoneNormalized: phone } : { email: email! }) }, orderBy: { createdAt: "desc" } });
}

// ---------------------------------------------------------------- retention (daily)

export async function applyRetention(org: Organization) {
  const r = getSettings(org).retention;
  const now = Date.now();
  const days = (n: number) => new Date(now - n * 86400_000);
  const actor: Actor = { type: "system", label: "retention policy" };
  const result = { anonymized: 0, spamDeleted: 0, recordingsCleared: 0, recordingsLeftInTwilio: 0, messagesRedacted: 0, holdsReleased: 0 };
  const notOnHold = { OR: [{ leadId: null }, { lead: { OR: [{ legalHoldUntil: null }, { legalHoldUntil: { lt: new Date() } }] } }] };

  if (r.lostLeadAnonymizeDays > 0) {
    const old = await db.lead.findMany({ where: { organizationId: org.id, stage: "CLOSED_LOST", anonymizedAt: null, OR: [{ closedAt: { lt: days(r.lostLeadAnonymizeDays) } }, { closedAt: null, updatedAt: { lt: days(r.lostLeadAnonymizeDays) } }] }, select: { id: true }, take: 2000 });
    for (const l of old) if (await anonymizeLead(org.id, l.id, actor, `lost lead inactive > ${r.lostLeadAnonymizeDays} days`)) result.anonymized++;
  }
  if (r.spamDeleteDays > 0) {
    // Cleared first: deleting a lead leaves its messages and calls behind, without a lead
    const spam = await db.lead.findMany({ where: { organizationId: org.id, isSpam: true, createdAt: { lt: days(r.spamDeleteDays) } }, take: 2000 });
    for (const l of spam) {
      const rec = await db.$transaction(
        async (tx) => {
          const cleared = await clearPersonalData(tx, org, l, "Deleted spam");
          await tx.lead.delete({ where: { id: l.id } });
          return cleared;
        },
        { timeout: 60_000, maxWait: 15_000 },
      );
      result.spamDeleted++;
      result.recordingsLeftInTwilio += rec.notDeletable;
    }
  }
  if (r.callRecordingDays > 0) {
    const old = { organizationId: org.id, createdAt: { lt: days(r.callRecordingDays) }, AND: [notOnHold] };
    for (;;) {
      const calls = await db.call.findMany({ where: { ...old, OR: [{ recordingUrl: { not: null } }, { summary: { not: null } }, { transcript: { not: [] } }] }, select: { id: true, providerSid: true }, take: 500 });
      if (!calls.length) break;
      const rec = await db.$transaction(async (tx) => {
        await tx.call.updateMany({ where: { id: { in: calls.map((c) => c.id) } }, data: CLEARED_CALL });
        return queueRecordingDeletion(tx, org, calls.map((c) => c.providerSid));
      });
      result.recordingsCleared += calls.length;
      result.recordingsLeftInTwilio += rec.notDeletable;
    }
    // the summary is also on the customer's timeline
    await db.activity.updateMany({ where: { ...old, type: "ai", title: { startsWith: "Call summary" }, body: { not: null } }, data: { body: null } });
  }
  if (r.messageDays > 0) {
    const old = { organizationId: org.id, createdAt: { lt: days(r.messageDays) }, AND: [notOnHold] };
    const m = await db.message.updateMany({ where: { ...old, body: { not: "[deleted]" } }, data: { body: "[deleted]", subject: null } });
    result.messagesRedacted = m.count;
    await db.activity.updateMany({ where: { ...old, type: "message", body: { not: null } }, data: { body: null } });
  }
  // Imports: unprocessed rows of one that failed are kept a week (so it can be retried), the summary for 90 days
  await db.leadImportChunk.deleteMany({ where: { import: { organizationId: org.id, status: { notIn: ["queued", "running"] }, createdAt: { lt: days(7) } } } });
  await db.leadImport.deleteMany({ where: { organizationId: org.id, status: { notIn: ["queued", "running"] }, createdAt: { lt: days(90) } } });
  // delete requests that were waiting for a legal hold to end
  const due = await db.dataRequest.findMany({ where: { organizationId: org.id, status: "on_hold", scheduledFor: { lte: new Date() } }, take: 500 });
  for (const d of due) {
    if (d.leadId) await anonymizeLead(org.id, d.leadId, actor, "legal hold ended");
    await db.dataRequest.update({ where: { id: d.id }, data: { status: "completed", completedAt: new Date() } });
    result.holdsReleased++;
  }
  if (Object.values(result).some(Boolean)) await audit(org.id, actor, "retention.run", null, result);
  return result;
}
