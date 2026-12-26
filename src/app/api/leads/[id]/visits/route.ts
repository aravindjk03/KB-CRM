import { z } from "zod";
import { route, body, json, HttpError } from "@/lib/api";
import { db } from "@/lib/db";
import { leadScope } from "@/lib/auth";
import { scheduleVisit } from "@/lib/visits";
import { optionalId } from "@/lib/validators";

type Ctx = { params: Promise<{ id: string }> };

export const POST = route("user", async (req, user, ctx: Ctx) => {
  const input = await body(req, z.object({ scheduledAt: z.string().datetime({ offset: true }), propertyId: optionalId }));
  const lead = await db.lead.findFirst({ where: { id: (await ctx.params).id, ...leadScope(user) } });
  if (!lead) throw new HttpError(404, "Lead not found");
  const visit = await scheduleVisit(user.organization, lead, { scheduledAt: new Date(input.scheduledAt), propertyId: input.propertyId, userId: user.id });
  return json({ visit }, 201);
});
