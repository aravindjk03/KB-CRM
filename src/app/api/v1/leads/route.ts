import { db } from "@/lib/db";
import { CORS_HEADERS, errorResponse, json, parseJson } from "@/lib/api";
import { orgFromApiKey } from "@/lib/apikey";
import { createLead, leadInput, publicLead } from "@/lib/leads";
import { parseStage } from "@/lib/validators";

export function OPTIONS() {
  return new Response(null, { headers: CORS_HEADERS });
}

/** GET /api/v1/leads?stage=&updatedSince=&limit= */
export async function GET(req: Request) {
  try {
    const org = await orgFromApiKey(req);
    const u = new URL(req.url);
    const since = u.searchParams.get("updatedSince");
    const leads = await db.lead.findMany({
      where: {
        organizationId: org.id,
        ...(parseStage(u.searchParams.get("stage")) ? { stage: parseStage(u.searchParams.get("stage")) } : {}),
        ...(since && !isNaN(Date.parse(since)) ? { updatedAt: { gte: new Date(since) } } : {}),
      },
      orderBy: { updatedAt: "desc" },
      take: Math.min(500, Number(u.searchParams.get("limit")) || 100),
    });
    return json({ data: leads.map(publicLead) });
  } catch (e) {
    return errorResponse(e);
  }
}

/** POST /api/v1/leads — create (or dedupe-merge) a lead and trigger automation. */
export async function POST(req: Request) {
  try {
    const org = await orgFromApiKey(req);
    const input = leadInput.parse(parseJson(await req.text()));
    const res = await createLead(org, { ...input, source: input.source || "api" });
    return json({ data: publicLead(res.lead), duplicate: res.duplicate, spam: res.spam }, res.duplicate ? 200 : 201);
  } catch (e) {
    return errorResponse(e);
  }
}
