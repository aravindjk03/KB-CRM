import { z } from "zod";
import { route, body, json, HttpError } from "@/lib/api";
import { db } from "@/lib/db";
import { leadScope } from "@/lib/auth";
import { sendToLead } from "@/lib/messaging";

type Ctx = { params: Promise<{ id: string }> };

export const POST = route("user", async (req, user, ctx: Ctx) => {
  const input = await body(req, z.object({ channel: z.enum(["WHATSAPP", "SMS", "EMAIL"]), body: z.string().trim().min(1).max(4000), subject: z.string().max(200).optional() }));
  const lead = await db.lead.findFirst({ where: { id: (await ctx.params).id, ...leadScope(user) } });
  if (!lead) throw new HttpError(404, "Lead not found");
  const r = await sendToLead(user.organization, lead, input.channel, input.body, { subject: input.subject, userId: user.id });
  if (!r.ok) throw new HttpError(400, r.skipped ? `Not sent: ${r.skipped}` : `Send failed: ${r.error}`);
  return json(r);
});
