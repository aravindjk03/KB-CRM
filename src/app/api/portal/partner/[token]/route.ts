import { db } from "@/lib/db";
import { body, errorResponse, json, HttpError } from "@/lib/api";
import { createLead, leadInput } from "@/lib/leads";
import { clientIp, rateLimit } from "@/lib/ratelimit";

/** Channel partners submit leads; the CRM records ownership so commission disputes are settled by timestamp. */
export async function POST(req: Request, ctx: { params: Promise<{ token: string }> }) {
  try {
    await rateLimit(`partner:${clientIp(req)}`, 30, 3600);
    const partner = await db.channelPartner.findUnique({ where: { portalToken: (await ctx.params).token }, include: { organization: true } });
    if (!partner || !partner.active) throw new HttpError(404, "Portal not found");
    const input = await body(req, leadInput);
    const res = await createLead(partner.organization, { ...input, source: "partner" }, { partnerId: partner.id });
    if (res.duplicate) {
      // Only tell partners about leads that are theirs: otherwise the portal becomes a way to
      // check, number by number, who is already an agency client.
      if (res.lead.partnerId === partner.id) return json({ ok: true, duplicate: true, message: "Already registered under you." });
      return json({ ok: true, duplicate: false, message: "Lead received. The agency will confirm ownership." }, 201);
    }
    await db.lead.update({ where: { id: res.lead.id }, data: { partnerId: partner.id } });
    return json({ ok: true, duplicate: false, message: "Lead registered under your name." }, 201);
  } catch (e) {
    return errorResponse(e);
  }
}
