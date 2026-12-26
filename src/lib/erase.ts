/**
 * Clears one customer's personal data from every table that can hold it, and deletes their call
 * recordings in the agency's own Twilio account. Used by deletion requests and the retention sweep.
 *
 * When you add a column or table that can hold something about a customer, add it here too:
 * tests/integration/erasure.test.ts looks for leftovers in the whole database.
 */
import { Prisma, type Lead, type Organization } from "@prisma/client";
import { audit } from "./audit";
import { sha256 } from "./crypto";
import { db } from "./db";
import { countryCodeFor, normalizePhone } from "./phone";
import { twilioClient } from "./providers/twilio";
import { enqueue } from "./queue";
import { getSecrets, SecretsUnreadableError } from "./settings";

const GONE = "[deleted]";

export type RecordingOutcome = { queued: number; notDeletable: number };

/** `after` is the label that replaces the customer's name. */
export async function clearPersonalData(tx: Prisma.TransactionClient, org: Organization, lead: Lead, after: string): Promise<RecordingOutcome> {
  const organizationId = org.id;
  const leadId = lead.id;
  // Contact details are unique enough to search for anywhere (very short ones are not real); a name is not, so it is only matched as a whole
  const contacts = [...new Set([lead.phoneNormalized, lead.phone?.trim(), lead.email].filter((x): x is string => Boolean(x && x.length >= 7)).map((x) => x.toLowerCase()))];
  const name = lead.name.trim();
  const mentions = (column: Prisma.Sql, needles: string[]) => Prisma.sql`EXISTS (SELECT 1 FROM unnest(${needles}::text[]) AS n WHERE strpos(lower(${column}), n) > 0)`;

  const calls = await tx.call.findMany({ where: { organizationId, leadId }, select: { providerSid: true } });
  const deals = (await tx.deal.findMany({ where: { organizationId, leadId }, select: { id: true } })).map((d) => d.id);
  const documents = (await tx.document.findMany({ where: { organizationId, OR: [{ leadId }, { dealId: { in: deals } }] }, select: { id: true } })).map((d) => d.id);

  await tx.lead.update({
    where: { id: leadId },
    data: {
      name: after, phone: null, phoneNormalized: null, email: null, notes: null, tags: [], locations: [], externalId: null,
      timeline: null, language: null, scoreReason: null, winFactors: Prisma.DbNull,
      lostReason: lead.lostReason?.split(" (")[0].slice(0, 20) ?? null, // the reason stays for reports, the free-text detail goes
      doNotContact: true, consentCall: false, consentWhatsapp: false, consentSms: false, consentEmail: false,
      anonymizedAt: new Date(), referralCode: sha256(`${leadId}:${Date.now()}`).slice(0, 64),
    },
  });
  await tx.message.updateMany({
    where: { organizationId, OR: [{ leadId }, ...(lead.phoneNormalized ? [{ leadId: null, to: { contains: lead.phoneNormalized } }, { leadId: null, from: { contains: lead.phoneNormalized } }] : [])] },
    data: { body: GONE, to: null, from: null, subject: null, error: null },
  });
  await tx.call.updateMany({ where: { organizationId, leadId }, data: { ...CLEARED_CALL, objections: [] } });
  await tx.siteVisit.updateMany({ where: { leadId }, data: { feedback: null, checkInLat: null, checkInLng: null } });
  await tx.trackingLink.deleteMany({ where: { leadId } });
  // Stage changes ("Stage: NEW → CONTACTED") say nothing about the person and explain the reports
  await tx.activity.updateMany({ where: { organizationId, leadId, NOT: { type: "stage_change", title: { startsWith: "Stage: " } } }, data: { title: GONE } });
  await tx.activity.updateMany({ where: { organizationId, leadId }, data: { body: null, meta: Prisma.DbNull } });
  // Whoever referred them has the name on their own timeline
  if (lead.referredById) await tx.activity.updateMany({ where: { organizationId, leadId: lead.referredById, title: `Referred a new lead: ${lead.name}` }, data: { title: "Referred a new lead" } });
  await tx.task.updateMany({ where: { organizationId, leadId }, data: { title: GONE, done: true } });
  // KYC copies, agreements and receipts are personal data: the files go, the deal figures stay for reporting
  await tx.document.deleteMany({ where: { id: { in: documents } } });
  await tx.deal.updateMany({ where: { organizationId, leadId }, data: { title: after, notes: null, cancelReason: null } });
  await tx.dealPayment.updateMany({ where: { dealId: { in: deals } }, data: { reference: null } });
  await tx.dealPayment.updateMany({ where: { dealId: { in: deals }, OR: [...contacts, name].map((n) => ({ label: { contains: n, mode: "insensitive" as const } })) }, data: { label: "Payment" } });
  await tx.sequenceEnrollment.updateMany({ where: { leadId }, data: { status: "stopped" } });
  await tx.duplicateSuggestion.deleteMany({ where: { OR: [{ leadAId: leadId }, { leadBId: leadId }] } });
  await tx.dataRequest.updateMany({ where: { organizationId, OR: [{ leadId }, { contact: { in: contacts.map(sha256) } }] }, data: { contact: null, otpHash: null } });

  // Notices about this customer, and others that name them (payment reminders, the daily plan)
  await tx.notification.deleteMany({ where: { organizationId, link: { startsWith: `/app/leads/${leadId}` } } });
  const candidates = await tx.notification.findMany({
    where: { organizationId, OR: [...contacts, name].flatMap((n) => [{ title: { contains: n, mode: "insensitive" as const } }, { body: { contains: n, mode: "insensitive" as const } }]), AND: [{ OR: [{ link: null }, { NOT: { link: { startsWith: "/app/leads/" } } }] }] },
    select: { id: true, title: true, body: true },
  });
  const escaped = [...contacts, name].map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
  const wholeWords = new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])(${escaped})(?![\\p{L}\\p{M}\\p{N}])`, "iu");
  await tx.notification.deleteMany({ where: { id: { in: candidates.filter((c) => wholeWords.test(`${c.title}\n${c.body ?? ""}`)).map((c) => c.id) } } });
  // Jobs of any status: finished webhook deliveries keep a copy of what was sent. The runner skips erased ones.
  await tx.$executeRaw`UPDATE "Job" SET "payload" = '{"erased": true}', "lastError" = NULL, "updatedAt" = now(),
      "status" = CASE WHEN "status" = 'PENDING' THEN 'CANCELLED'::"JobStatus" ELSE "status" END
    WHERE "organizationId" = ${organizationId} AND (strpos("payload"::text, ${leadId}) > 0 OR ${mentions(Prisma.sql`"payload"::text`, contacts)})`;
  await tx.$executeRaw`UPDATE "Job" SET "lastError" = NULL WHERE "organizationId" = ${organizationId} AND "lastError" IS NOT NULL AND ${mentions(Prisma.sql`"lastError"`, [...contacts, name.toLowerCase()])}`;
  // The audit trail keeps who did what and when, without the customer's details
  await tx.$executeRaw`UPDATE "AuditLog" a SET "meta" = "meta" - ARRAY['mergedName', 'mergedPhone', 'filename', 'title', 'notes', 'cancelReason', 'errors']
    WHERE "organizationId" = ${organizationId} AND jsonb_typeof("meta") = 'object' AND ("targetId" = ANY(${[leadId, ...deals, ...documents]}) OR "meta"->>'leadId' = ${leadId} OR "meta"->>'dealId' = ANY(${deals})
      OR EXISTS (SELECT 1 FROM "AuditLog" b WHERE b."organizationId" = a."organizationId" AND b."targetId" = a."targetId" AND b."meta"->>'leadId' = ${leadId}))`;
  await tx.$executeRaw`UPDATE "AuditLog" SET "meta" = '{"erased": true}' WHERE "organizationId" = ${organizationId} AND "meta" IS NOT NULL AND ${mentions(Prisma.sql`"meta"::text`, contacts)}`;
  await tx.$executeRaw`DELETE FROM "RateLimit" WHERE strpos("key", ${organizationId}) > 0 AND ${mentions(Prisma.sql`"key"`, contacts)}`;
  await clearImportRows(tx, org, lead);
  // (The offline models hold only hashed word counts, and nightly training leaves erased customers out.)

  return queueRecordingDeletion(tx, org, calls.map((c) => c.providerSid));
}

/** Spreadsheet rows still waiting to be imported (or kept for a retry). An emptied row is skipped as "missing name". */
async function clearImportRows(tx: Prisma.TransactionClient, org: Organization, lead: Lead) {
  const chunks = await tx.leadImportChunk.findMany({ where: { import: { organizationId: org.id } } });
  for (const c of chunks) {
    let hit = false;
    const rows = (c.rows as Record<string, string>[]).map((row) => {
      const theirs = Object.values(row).some((v) => (lead.email && v.trim().toLowerCase() === lead.email.toLowerCase()) || (lead.phoneNormalized && normalizePhone(v, countryCodeFor(org)) === lead.phoneNormalized));
      hit ||= theirs;
      return theirs ? {} : row;
    });
    if (hit) await tx.leadImportChunk.update({ where: { importId_startRow: { importId: c.importId, startRow: c.startRow } }, data: { rows } });
  }
}

/** Everything a call says about the person. `providerSid` stays: it is what finds the recording in Twilio. */
export const CLEARED_CALL = { transcript: [], summary: null, recordingUrl: null, extracted: Prisma.DbNull };

const SIDS_PER_JOB = 50;

/** Queues deletion of these calls' recordings, committed together with the caller's changes. Without Twilio credentials nothing can be deleted there. */
export async function queueRecordingDeletion(tx: Prisma.TransactionClient, org: Pick<Organization, "id" | "secrets">, providerSids: (string | null)[]): Promise<RecordingOutcome> {
  const callSids = providerSids.filter((s): s is string => /^CA[0-9a-f]{32}$/i.test(s ?? ""));
  if (!callSids.length) return { queued: 0, notDeletable: 0 };
  let connected = false;
  try {
    const s = getSecrets(org);
    connected = Boolean(s.twilioAccountSid && s.twilioAuthToken);
  } catch (e) {
    if (!(e instanceof SecretsUnreadableError)) throw e;
  }
  if (!connected) return { queued: 0, notDeletable: callSids.length };
  for (let i = 0; i < callSids.length; i += SIDS_PER_JOB) await enqueue(org.id, "delete_recordings", { callSids: callSids.slice(i, i + SIDS_PER_JOB) }, { maxAttempts: 8, tx });
  return { queued: callSids.length, notDeletable: 0 };
}

type RecordingsApi = {
  list: (o: { callSid: string; limit: number }) => Promise<{ sid: string }[]>;
  remove: (sid: string) => Promise<unknown>;
};

/** Job handler. Safe to repeat: a recording that is already gone counts as deleted. */
export async function deleteRecordings(organizationId: string, callSids: string[], api?: RecordingsApi) {
  if (!api) {
    const client = twilioClient(await db.organization.findUniqueOrThrow({ where: { id: organizationId } }));
    api = { list: (o) => client.recordings.list(o), remove: (sid) => client.recordings(sid).remove() };
  }
  let recordings = 0;
  for (const callSid of callSids) {
    for (const r of await api.list({ callSid, limit: 100 }).catch(notFound([]))) {
      await api.remove(r.sid).catch(notFound(undefined));
      recordings++;
    }
  }
  await audit(organizationId, { type: "system", label: "recordings" }, "privacy.recordings_deleted", null, { calls: callSids.length, recordings });
}

const notFound = <T>(value: T) => (e: unknown): T => {
  if ((e as { status?: number })?.status === 404) return value;
  throw e;
};
