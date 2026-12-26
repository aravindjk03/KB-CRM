import { z } from "zod";
import { db } from "@/lib/db";
import { errorResponse, json, parseJson, HttpError } from "@/lib/api";
import { orgFromApiKey } from "@/lib/apikey";
import { changeStage, publicLead } from "@/lib/leads";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(req: Request, ctx: Ctx) {
  try {
    const org = await orgFromApiKey(req);
    const lead = await db.lead.findFirst({ where: { id: (await ctx.params).id, organizationId: org.id } });
    if (!lead) throw new HttpError(404, "Lead not found");
    return json({ data: publicLead(lead) });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function PATCH(req: Request, ctx: Ctx) {
  try {
    const org = await orgFromApiKey(req);
    const id = (await ctx.params).id;
    const input = z.object({
      stage: z.enum(["NEW", "CONTACTED", "QUALIFIED", "VISIT_SCHEDULED", "VISITED", "NEGOTIATION", "BOOKED", "CLOSED_WON", "CLOSED_LOST"]).optional(),
      notes: z.string().max(5000).optional(),
      tags: z.array(z.string().max(40)).optional(),
      dealValue: z.number().int().max(2_147_483_647).optional(),
    }).parse(parseJson(await req.text()));
    const lead = await db.lead.findFirst({ where: { id, organizationId: org.id } });
    if (!lead) throw new HttpError(404, "Lead not found");
    await db.lead.update({ where: { id }, data: { notes: input.notes, tags: input.tags } });
    if (input.stage) await changeStage(org, id, input.stage, null, { dealValue: input.dealValue });
    return json({ data: publicLead(await db.lead.findUniqueOrThrow({ where: { id } })) });
  } catch (e) {
    return errorResponse(e);
  }
}
