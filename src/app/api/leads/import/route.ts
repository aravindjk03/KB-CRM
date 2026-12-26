import { route, json, parseJson, HttpError } from "@/lib/api";
import { audit } from "@/lib/audit";
import { importBody, importInline, importStatus, INLINE_ROWS, MAX_BYTES, MAX_ROWS, startImport } from "@/lib/lead-import";

const TOO_BIG = `This file is too big. Split it into files of up to ${MAX_ROWS.toLocaleString("en-US")} rows and ${MAX_BYTES / 1024 / 1024} MB.`;

/**
 * Bulk import (from CSV parsed client-side). Up to INLINE_ROWS rows are imported right away (200 with the result);
 * more run in the background (202 with an import id to poll at GET /api/leads/import/:id).
 */
export const POST = route("manager", async (req, user) => {
  if (!(req.headers.get("content-type") || "").toLowerCase().includes("application/json")) throw new HttpError(415, "Content-Type must be application/json");
  if (Number(req.headers.get("content-length")) > MAX_BYTES) throw new HttpError(413, TOO_BIG);
  const text = await req.text();
  if (Buffer.byteLength(text) > MAX_BYTES) throw new HttpError(413, TOO_BIG);
  const { rows, allConsented = false } = importBody.parse(parseJson(text));
  if (rows.length > MAX_ROWS) throw new HttpError(413, TOO_BIG);
  if (rows.length > INLINE_ROWS) {
    const imp = await startImport(user.organizationId, user.id, rows, allConsented);
    return json({ background: true, import: await importStatus(user.organizationId, imp.id) }, 202);
  }
  const r = await importInline(user.organization, user.id, rows, allConsented);
  await audit(user.organizationId, { type: "user", id: user.id, label: user.email }, "lead.import", { type: "lead", id: "bulk" }, { rows: rows.length, created: r.created, duplicates: r.duplicates, failed: r.failed, allConsented });
  return json({ background: false, ...r });
});

/** The import that is running now, if any (so the screen can pick it up again after a reload). */
export const GET = route("manager", async (_req, user) => json({ import: await importStatus(user.organizationId) }));
