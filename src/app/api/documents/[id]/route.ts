import { route, json, HttpError } from "@/lib/api";
import { db } from "@/lib/db";
import { isManager, leadScope, type CurrentUser } from "@/lib/auth";
import { audit } from "@/lib/audit";

type Ctx = { params: Promise<{ id: string }> };

/** A document is visible when its lead is visible to the caller (property files: whole agency). */
async function visible(user: CurrentUser, id: string) {
  const doc = await db.document.findFirst({ where: { id, organizationId: user.organizationId }, select: { id: true, leadId: true, uploadedById: true, filename: true, mime: true, size: true } });
  if (!doc) return null;
  if (doc.leadId && !(await db.lead.findFirst({ where: { id: doc.leadId, ...leadScope(user) }, select: { id: true } }))) return null;
  return doc;
}

export const GET = route("user", async (_req, user, ctx: Ctx) => {
  const meta = await visible(user, (await ctx.params).id);
  if (!meta) throw new HttpError(404, "Document not found");
  const doc = await db.document.findUniqueOrThrow({ where: { id: meta.id }, select: { data: true } });
  await audit(user.organizationId, { type: "user", id: user.id, label: user.email }, "document.download", { type: "document", id: meta.id }, { filename: meta.filename });
  return new Response(new Uint8Array(doc.data), {
    headers: {
      "Content-Type": meta.mime,
      "Content-Length": String(meta.size),
      // always a download, never rendered in our origin
      "Content-Disposition": `attachment; filename="${meta.filename.replace(/[^\x20-\x7e]/g, "_").replace(/"/g, "")}"; filename*=UTF-8''${encodeURIComponent(meta.filename)}`,
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "Cache-Control": "private, no-store",
    },
  });
});

export const DELETE = route("user", async (_req, user, ctx: Ctx) => {
  const doc = await visible(user, (await ctx.params).id);
  if (!doc) throw new HttpError(404, "Document not found");
  if (!isManager(user) && doc.uploadedById !== user.id) throw new HttpError(403, "Only the uploader or a manager can delete this file");
  await db.document.delete({ where: { id: doc.id } });
  await audit(user.organizationId, { type: "user", id: user.id, label: user.email }, "document.delete", { type: "document", id: doc.id }, { filename: doc.filename });
  return json({ ok: true });
});
