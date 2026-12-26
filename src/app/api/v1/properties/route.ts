import { db } from "@/lib/db";
import { CORS_HEADERS, errorResponse, json, parseJson } from "@/lib/api";
import { orgFromApiKey } from "@/lib/apikey";
import { enqueue } from "@/lib/queue";
import { propertyInput } from "../../properties/schema";

export function OPTIONS() {
  return new Response(null, { headers: CORS_HEADERS });
}

/** GET /api/v1/properties?status=AVAILABLE — e.g. to render listings on your own website. */
export async function GET(req: Request) {
  try {
    const org = await orgFromApiKey(req);
    const s = new URL(req.url).searchParams.get("status");
    const status = s && ["AVAILABLE", "ON_HOLD", "SOLD", "RENTED", "DRAFT"].includes(s) ? s : null;
    const data = await db.property.findMany({ where: { organizationId: org.id, ...(status ? { status: status as never } : {}) }, orderBy: { updatedAt: "desc" }, take: 500 });
    return json({ data });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function POST(req: Request) {
  try {
    const org = await orgFromApiKey(req);
    const input = propertyInput.parse(parseJson(await req.text()));
    const p = await db.property.create({ data: { ...input, brochureUrl: input.brochureUrl || null, tourUrl: input.tourUrl || null, ownerId: null, organizationId: org.id } });
    if (p.status === "AVAILABLE") await enqueue(org.id, "match_property", { propertyId: p.id }, { delaySeconds: 30 });
    return json({ data: p }, 201);
  } catch (e) {
    return errorResponse(e);
  }
}
