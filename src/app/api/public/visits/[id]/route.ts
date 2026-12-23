import { z } from "zod";
import { db } from "@/lib/db";
import { body, errorResponse, json, HttpError } from "@/lib/api";
import { logActivity, notifyLeadOwner } from "@/lib/activity";
import { clientIp, rateLimit } from "@/lib/ratelimit";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    await rateLimit(`feedback:${clientIp(req)}`, 10, 3600);
    const { rating, feedback } = await body(req, z.object({ rating: z.number().int().min(1).max(5), feedback: z.string().max(2000).optional() }));
    const v = await db.siteVisit.findUnique({ where: { id: (await ctx.params).id }, include: { lead: true } });
    if (!v) throw new HttpError(404, "Visit not found");
    if (v.rating) throw new HttpError(409, "Feedback already submitted");
    await db.siteVisit.update({ where: { id: v.id }, data: { rating, feedback, status: v.status === "scheduled" ? "completed" : v.status } });
    await logActivity({ organizationId: v.organizationId, leadId: v.leadId, type: "visit", title: `Visit feedback: ${rating}/5`, body: feedback });
    await notifyLeadOwner(v.lead, `${rating >= 4 ? "" : "Attention: "}${v.lead.name} rated the visit ${rating}/5`, feedback);
    return json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
