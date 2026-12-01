import { z } from "zod";
import { route, body, json, HttpError } from "@/lib/api";
import { db } from "@/lib/db";
import { leadScope } from "@/lib/auth";
import { trackedLink } from "@/lib/tracking";
import { sendToLead } from "@/lib/messaging";
import { money } from "@/lib/format";

type Ctx = { params: Promise<{ id: string }> };

/** Sends a property to a lead on WhatsApp with a personal tracked link. */
export const POST = route("user", async (req, user, ctx: Ctx) => {
  const { leadId, send } = await body(req, z.object({ leadId: z.string(), send: z.boolean().default(true) }));
  const p = await db.property.findFirst({ where: { id: (await ctx.params).id, organizationId: user.organizationId } });
  const lead = await db.lead.findFirst({ where: { id: leadId, ...leadScope(user) } });
  if (!p || !lead) throw new HttpError(404, "Not found");
  const url = await trackedLink(user.organization, { leadId, propertyId: p.id });
  await db.leadProperty.upsert({
    where: { leadId_propertyId: { leadId, propertyId: p.id } },
    create: { leadId, propertyId: p.id, status: "sent" },
    update: { status: "sent" },
  });
  if (send) {
    const r = await sendToLead(user.organization, lead, "WHATSAPP", `Hi ${lead.name.split(" ")[0]}, have a look at ${p.title} in ${p.locality} — ${money(p.price, user.organization.currency)}: ${url}`, { userId: user.id });
    return json({ url, sent: r.ok, detail: r.skipped ?? r.error });
  }
  return json({ url, sent: false });
});
