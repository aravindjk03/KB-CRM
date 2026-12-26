/**
 * CSV lead import. Small files are imported while the user waits; larger ones are stored and worked through
 * by the job queue in short slices, so a big file never blocks other agencies' jobs for long.
 *
 * Exactly once per row: the cursor (`nextRow`) and counters move in the same transaction that saves the lead,
 * and only from the row we expect. A worker that dies mid-file resumes at the next row, and two workers on the
 * same import can't both save a row.
 */
import { z } from "zod";
import { Prisma, type Organization } from "@prisma/client";
import { db } from "./db";
import { HttpError } from "./errors";
import { createLead, leadInput, type LeadInput } from "./leads";
import { parseBudget } from "./ml/extract";
import { countryCodeFor, normalizePhone } from "./phone";
import { enqueue } from "./queue";
import { audit } from "./audit";

export const INLINE_ROWS = 200; // up to this many rows are imported within the request
export const MAX_ROWS = 20_000;
export const MAX_BYTES = 8 * 1024 * 1024;
const CHUNK_ROWS = 250;
const SLICE_MS = 10_000;

export type ImportRow = Record<string, string>;
type Outcome = "created" | "duplicates" | "failed";

const YES = /^(y|yes|true|1|opted[ _-]?in|haan|ஆம்)$/i;
const BLANK = /^(-+|n\/?a|nil|none|null)$/i; // what people type into cells they have no value for

/** Spreadsheet line number of a row: 1-based, after the header line. */
const line = (index: number) => index + 2;

/** Turns one CSV row into a lead, or throws an HttpError that says what is wrong with it. */
export function parseRow(r: ImportRow, opts: { allConsented: boolean; countryCode: string }): LeadInput {
  const get = (...keys: string[]) => keys.map((k) => r[k] ?? r[k.toLowerCase()]).find((v) => v && v.trim() && !BLANK.test(v.trim()))?.trim();
  const name = get("name", "Name", "full_name");
  if (!name) throw new HttpError(400, "missing name");
  const phone = get("phone", "Phone", "mobile", "Mobile");
  const email = get("email", "Email");
  if (!phone && !email) throw new HttpError(400, "needs a phone or email");
  if (!email && !normalizePhone(phone, opts.countryCode)) throw new HttpError(400, "phone number is not valid");
  const budgetRaw = get("budget", "Budget", "budgetMax");
  const budget = budgetRaw ? (/^\d+$/.test(budgetRaw.replace(/,/g, "")) ? Number(budgetRaw.replace(/,/g, "")) : (parseBudget(budgetRaw).budgetMax ?? parseBudget(budgetRaw).budgetMin ?? null)) : null;
  // Consent is never assumed: a row is contactable only if its consent column says yes, or the importer
  // confirmed that every contact in the file opted in.
  const consentCell = get("consent", "Consent", "opt_in", "optin");
  const parsed = leadInput.safeParse({
    name,
    phone,
    email: email || null,
    source: get("source", "Source") || "import",
    budgetMax: budget && budget > 0 && budget <= 2_000_000_000 ? budget : null,
    locations: (get("location", "Location", "locations") || "").split(/[;,|]/).map((s) => s.trim()).filter(Boolean),
    notes: get("notes", "Notes"),
    consent: opts.allConsented || (consentCell ? YES.test(consentCell) : false),
  });
  if (!parsed.success) throw new HttpError(400, parsed.error.issues.map((x) => `${x.path.join(".")}: ${x.message}`).join("; "));
  return parsed.data;
}

type RowResult = { outcome: Outcome; error?: string; limitReached?: boolean };

/** Imported leads skip the speed-to-lead automation; duplicates are merged by createLead as everywhere else. */
async function importRow(org: Organization, row: ImportRow, opts: { allConsented: boolean; userId: string | null; inTx?: (tx: Prisma.TransactionClient, outcome: "created" | "duplicate") => Promise<void> }): Promise<RowResult> {
  let saved: Outcome | null = null;
  try {
    const res = await createLead(org, parseRow(row, { allConsented: opts.allConsented, countryCode: countryCodeFor(org) }), {
      userId: opts.userId,
      skipAutomation: true,
      bulk: true,
      inTx: async (tx, outcome) => {
        await opts.inTx?.(tx, outcome);
        saved = outcome === "created" ? "created" : "duplicates";
      },
    });
    return { outcome: res.duplicate ? "duplicates" : "created" };
  } catch (e) {
    if (e instanceof HttpError) return { outcome: "failed", error: e.message, limitReached: e.status === 402 };
    if (e instanceof CursorMoved || isOutage(e)) throw e;
    console.error("[import] row failed", e);
    // The lead itself was saved; only a follow-up step (assignment, webhook) went wrong.
    if (saved) return { outcome: saved };
    return { outcome: "failed", error: "could not be saved" };
  }
}

/** Database unreachable or overloaded: stop and retry later instead of writing off every remaining row. */
function isOutage(e: unknown) {
  return e instanceof Prisma.PrismaClientInitializationError || (e instanceof Prisma.PrismaClientKnownRequestError && /^(P1\d{3}|P2024|P2028|P2034)$/.test(e.code));
}

export async function importInline(org: Organization, userId: string, rows: ImportRow[], allConsented: boolean) {
  const startedAt = new Date();
  const totals = { created: 0, duplicates: 0, failed: 0, stopped: false, errors: [] as { row: number; error: string }[] };
  for (let i = 0; i < rows.length; i++) {
    const r = await importRow(org, rows[i], { allConsented, userId });
    totals[r.outcome]++;
    if (r.error) totals.errors.push({ row: line(i), error: r.error });
    if (r.limitReached) {
      // stop instead of failing every remaining row the same way
      totals.failed += rows.length - i - 1;
      totals.stopped = true;
      break;
    }
  }
  if (totals.created) await afterImport(org.id, userId, startedAt);
  return totals;
}

/** Follow-up work done once for the whole file: one duplicate scan, and one notice per agent who was given leads. */
async function afterImport(organizationId: string, importedById: string | null, since: Date) {
  await enqueue(organizationId, "scan_duplicates", {}, { delaySeconds: 5 });
  const given = await db.lead.groupBy({
    by: ["assignedToId"],
    where: { organizationId, createdAt: { gte: since }, assignedToId: { not: null }, activities: { some: { userId: importedById, type: "system", title: { startsWith: "Lead created from" } } } },
    _count: true,
  });
  const others = given.filter((g) => g.assignedToId !== importedById); // the importer sees the result on screen
  if (others.length) await db.notification.createMany({ data: others.map((g) => ({ organizationId, userId: g.assignedToId, title: "Imported leads assigned to you", body: `${g._count} new leads from a file import.`, link: "/app/leads?view=mine" })) });
}

/** Stores the rows and queues the work. One import at a time per agency. */
export async function startImport(organizationId: string, userId: string, rows: ImportRow[], allConsented: boolean) {
  return db.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`import:${organizationId}`}))`;
      if (await tx.leadImport.count({ where: { organizationId, status: { in: ["queued", "running"] } } })) throw new HttpError(409, "Another import is still running. Wait for it to finish, then try again.");
      const created = await tx.leadImport.create({ data: { organizationId, createdById: userId, allConsented, totalRows: rows.length } });
      for (let i = 0; i < rows.length; i += CHUNK_ROWS) await tx.leadImportChunk.create({ data: { importId: created.id, startRow: i, rows: rows.slice(i, i + CHUNK_ROWS) } });
      await queueSlice(organizationId, created.id, 0, tx);
      return created;
    },
    { timeout: 60_000, maxWait: 15_000 },
  );
}

const queueSlice = (organizationId: string, importId: string, at: number, tx?: Prisma.TransactionClient) =>
  enqueue(organizationId, "lead_import", { importId }, { dedupeKey: `lead_import:${importId}:${at}`, maxAttempts: 5, tx });

class CursorMoved extends Error {
  constructor() {
    super("import cursor moved");
  }
}

/** Counts row `at` as finished, but only if it is still the next one. */
async function advance(client: Prisma.TransactionClient, importId: string, at: number, outcome: Outcome) {
  const r = await client.leadImport.updateMany({ where: { id: importId, status: "running", nextRow: at }, data: { nextRow: at + 1, [outcome]: { increment: 1 } } });
  if (!r.count) throw new CursorMoved();
}

/** Job handler: imports rows for a few seconds, then queues the next slice (or finishes). */
export async function runImportSlice(organizationId: string, importId: string, sliceMs = SLICE_MS) {
  const org = await db.organization.findUniqueOrThrow({ where: { id: organizationId } });
  // "failed" is accepted too: an admin may retry the job from Settings
  await db.leadImport.updateMany({ where: { id: importId, organizationId, status: { in: ["queued", "failed"] } }, data: { status: "running", finishedAt: null } });
  const imp = await db.leadImport.findFirst({ where: { id: importId, organizationId, status: "running" } });
  if (!imp) return;
  const until = Date.now() + sliceMs;
  let at = imp.nextRow;
  let stopped = false;
  try {
    while (at < imp.totalRows && !stopped) {
      const chunk = await db.leadImportChunk.findFirst({ where: { importId, startRow: { lte: at } }, orderBy: { startRow: "desc" } });
      const rows = (chunk?.rows ?? []) as ImportRow[];
      const end = (chunk?.startRow ?? 0) + rows.length;
      if (!chunk || at >= end) throw new Error("The rows of this import are no longer stored. Please import the file again.");
      while (at < end) {
        const r = await importRow(org, rows[at - chunk.startRow], { allConsented: imp.allConsented, userId: imp.createdById, inTx: (tx, outcome) => advance(tx, importId, at, outcome === "created" ? "created" : "duplicates") });
        if (r.outcome === "failed") {
          await db.$transaction(async (tx) => {
            await advance(tx, importId, at, "failed");
            await tx.leadImportError.create({ data: { importId, row: line(at), error: (r.error ?? "could not be saved").slice(0, 500) } });
          });
        }
        at++;
        if (r.limitReached) {
          stopped = true;
          break;
        }
        if (Date.now() >= until && at < imp.totalRows) {
          if (at === end) await db.leadImportChunk.deleteMany({ where: { importId, startRow: chunk.startRow } });
          await queueSlice(organizationId, importId, at);
          return;
        }
      }
      await db.leadImportChunk.deleteMany({ where: { importId, startRow: chunk.startRow } });
    }
  } catch (e) {
    if (!(e instanceof CursorMoved)) throw e;
    // Another worker took over after our lease expired: it carries on from its own cursor.
    const now = await db.leadImport.findUnique({ where: { id: importId } });
    if (!now || now.status !== "running" || now.nextRow > at) return;
    throw e;
  }
  await finish(org, importId, at, stopped);
}

async function finish(org: Organization, importId: string, at: number, stopped: boolean) {
  const done = await db.$transaction(async (tx) => {
    const cur = await tx.leadImport.findUniqueOrThrow({ where: { id: importId } });
    const r = await tx.leadImport.updateMany({
      where: { id: importId, status: "running", nextRow: at },
      data: { status: stopped ? "stopped" : "done", finishedAt: new Date(), failed: { increment: cur.totalRows - at } },
    });
    if (!r.count) return null;
    await tx.leadImportChunk.deleteMany({ where: { importId } });
    const imp = await tx.leadImport.findUniqueOrThrow({ where: { id: importId } });
    if (imp.createdById)
      await tx.notification.create({
        data: { organizationId: org.id, userId: imp.createdById, title: stopped ? "Lead import stopped: plan limit reached" : "Lead import finished", body: `${imp.created} new, ${imp.duplicates} merged with existing leads, ${imp.failed} skipped.`, link: `/app/leads?import=${importId}` },
      });
    return imp;
  });
  if (!done) return;
  if (done.created) await afterImport(org.id, done.createdById, done.createdAt);
  await audit(org.id, { type: "user", id: done.createdById }, "lead.import", { type: "lead", id: "bulk" }, { rows: done.totalRows, created: done.created, duplicates: done.duplicates, failed: done.failed, allConsented: done.allConsented });
}

/** The job used up its retries. The rows stay stored for a week so an admin can retry it from Settings. */
export async function failImport(organizationId: string, importId: string) {
  const r = await db.leadImport.updateMany({ where: { id: importId, organizationId, status: { in: ["queued", "running"] } }, data: { status: "failed", finishedAt: new Date() } });
  if (!r.count) return;
  const imp = await db.leadImport.findUniqueOrThrow({ where: { id: importId } });
  if (imp.createdById)
    await db.notification.create({
      data: { organizationId, userId: imp.createdById, title: "Lead import could not finish", body: `It stopped after ${imp.nextRow} of ${imp.totalRows} rows. An admin can retry it in Settings, under Security, and it will continue from there.`, link: `/app/leads?import=${importId}` },
    });
}

/** What the import screen polls. */
export async function importStatus(organizationId: string, importId?: string) {
  const imp = await db.leadImport.findFirst({ where: { organizationId, ...(importId ? { id: importId } : { status: { in: ["queued", "running"] } }) }, orderBy: { createdAt: "desc" }, include: { errors: { orderBy: { row: "asc" }, take: 100 } } });
  if (!imp) return null;
  return { id: imp.id, status: imp.status, total: imp.totalRows, processed: imp.nextRow, created: imp.created, duplicates: imp.duplicates, failed: imp.failed, errors: imp.errors.map((e) => ({ row: e.row, error: e.error })) };
}

export const importBody = z.object({
  rows: z.array(z.record(z.string().max(200).refine((k) => !k.includes("\0")), z.string())),
  allConsented: z.boolean().optional(),
});
