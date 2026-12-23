import { z } from "zod";
import { route, body, json, HttpError } from "@/lib/api";
import { db } from "@/lib/db";
import { leadScope } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { DOC_KINDS, storeDocument } from "@/lib/documents";
import { rateLimit } from "@/lib/ratelimit";
import { dealScope } from "@/lib/deals";

const META = { id: true, filename: true, kind: true, size: true, mime: true, createdAt: true, leadId: true, dealId: true, propertyId: true, uploadedBy: { select: { name: true } } } as const;

/** Lists documents on one lead, deal or property the caller can see. */
export const GET = route("user", async (req, user) => {
  const u = new URL(req.url).searchParams;
  const leadId = u.get("leadId"), dealId = u.get("dealId"), propertyId = u.get("propertyId");
  if (leadId && !(await db.lead.findFirst({ where: { id: leadId, ...leadScope(user) }, select: { id: true } }))) throw new HttpError(404, "Lead not found");
  if (dealId && !(await db.deal.findFirst({ where: { id: dealId, ...dealScope(user) }, select: { id: true } }))) throw new HttpError(404, "Deal not found");
  if (!leadId && !dealId && !propertyId) throw new HttpError(400, "Give leadId, dealId or propertyId");
  const documents = await db.document.findMany({
    where: { organizationId: user.organizationId, ...(leadId ? { leadId } : {}), ...(dealId ? { dealId } : {}), ...(propertyId ? { propertyId } : {}) },
    select: META,
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  return json({ documents });
});

const upload = z.object({
  filename: z.string().trim().min(1).max(200),
  data: z.string().min(1).max(7_200_000), // base64 of ≤ 5 MB
  kind: z.enum(DOC_KINDS).default("other"),
  leadId: z.string().max(40).nullable().optional(),
  dealId: z.string().max(40).nullable().optional(),
  propertyId: z.string().max(40).nullable().optional(),
});

export const POST = route("user", async (req, user) => {
  await rateLimit(`doc-upload:${user.id}`, 60, 3600);
  const input = await body(req, upload);
  let leadId = input.leadId ?? null;
  if (input.dealId) {
    const deal = await db.deal.findFirst({ where: { id: input.dealId, ...dealScope(user) }, select: { leadId: true } });
    if (!deal) throw new HttpError(404, "Deal not found");
    leadId = deal.leadId;
  } else if (leadId) {
    if (!(await db.lead.findFirst({ where: { id: leadId, ...leadScope(user) }, select: { id: true } }))) throw new HttpError(404, "Lead not found");
  } else if (input.propertyId) {
    if (!(await db.property.findFirst({ where: { id: input.propertyId, organizationId: user.organizationId }, select: { id: true } }))) throw new HttpError(404, "Property not found");
  } else throw new HttpError(400, "Attach the file to a lead, deal or property");
  const doc = await storeDocument({ organizationId: user.organizationId, uploadedById: user.id, filename: input.filename, base64: input.data, kind: input.kind, leadId, dealId: input.dealId ?? null, propertyId: input.dealId || leadId ? null : (input.propertyId ?? null) });
  await audit(user.organizationId, { type: "user", id: user.id, label: user.email }, "document.upload", { type: "document", id: doc.id }, { filename: doc.filename, kind: doc.kind, leadId, dealId: input.dealId ?? null });
  return json({ document: doc }, 201);
});
