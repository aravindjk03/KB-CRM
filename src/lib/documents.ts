import { createHash } from "crypto";
import { db } from "./db";
import { HttpError } from "./errors";

export const DOC_KINDS = ["kyc", "agreement", "receipt", "brochure", "floor_plan", "other"] as const;
export const MAX_DOC_BYTES = 5 * 1024 * 1024;
const ORG_QUOTA_BYTES = Number(process.env.DOCUMENT_QUOTA_MB ?? 1024) * 1024 * 1024;

/** Only these types are accepted, and the bytes must match the claimed type (no HTML/SVG/scripts). */
const SIGNATURES: { mime: string; ext: string[]; test: (b: Buffer) => boolean }[] = [
  { mime: "application/pdf", ext: ["pdf"], test: (b) => b.subarray(0, 5).toString("latin1") === "%PDF-" },
  { mime: "image/png", ext: ["png"], test: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  { mime: "image/jpeg", ext: ["jpg", "jpeg"], test: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { mime: "image/webp", ext: ["webp"], test: (b) => b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP" },
  {
    mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ext: ["docx"],
    test: (b) => b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04,
  },
];

export function sniff(filename: string, data: Buffer): string {
  const ext = filename.toLowerCase().split(".").pop() ?? "";
  const sig = SIGNATURES.find((s) => s.ext.includes(ext));
  if (!sig) throw new HttpError(415, "Upload a PDF, JPG, PNG, WEBP or DOCX file");
  if (!sig.test(data)) throw new HttpError(415, "The file's contents don't match its type");
  return sig.mime;
}

export function safeFilename(name: string) {
  const base = name.replace(/[\\/]/g, "_").replace(/[\u0000-\u001f\u007f"<>|:*?]/g, "").trim().slice(0, 120);
  return base || "document";
}

export async function storeDocument(input: {
  organizationId: string;
  uploadedById: string;
  filename: string;
  base64: string;
  kind: (typeof DOC_KINDS)[number];
  leadId?: string | null;
  dealId?: string | null;
  propertyId?: string | null;
}) {
  const data = Buffer.from(input.base64, "base64");
  if (!data.length) throw new HttpError(400, "Empty file");
  if (data.length > MAX_DOC_BYTES) throw new HttpError(413, "Files can be up to 5 MB");
  const filename = safeFilename(input.filename);
  const mime = sniff(filename, data);
  const used = await db.document.aggregate({ where: { organizationId: input.organizationId }, _sum: { size: true } });
  if ((used._sum.size ?? 0) + data.length > ORG_QUOTA_BYTES) throw new HttpError(413, "Your document storage is full. Delete old files or contact support.");
  return db.document.create({
    data: {
      organizationId: input.organizationId,
      uploadedById: input.uploadedById,
      leadId: input.leadId ?? null,
      dealId: input.dealId ?? null,
      propertyId: input.propertyId ?? null,
      kind: input.kind,
      filename,
      mime,
      size: data.length,
      sha256: createHash("sha256").update(data).digest("hex"),
      data,
    },
    select: { id: true, filename: true, kind: true, size: true, mime: true, createdAt: true },
  });
}
