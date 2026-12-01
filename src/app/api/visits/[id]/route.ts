import { z } from "zod";
import { route, body, json, HttpError } from "@/lib/api";
import { db } from "@/lib/db";
import { logActivity } from "@/lib/activity";
import { emitEvent } from "@/lib/webhooks";
import { isManager, leadScope } from "@/lib/auth";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = route("user", async (req, user, ctx: Ctx) => {
  const input = await body(req, z.object({
    status: z.enum(["scheduled", "checked_in", "completed", "no_show", "cancelled"]).optional(),
    lat: z.number().optional(),
    lng: z.number().optional(),
    feedback: z.string().max(2000).optional(),
    rating: z.number().int().min(1).max(5).optional(),
    scheduledAt: z.string().datetime({ offset: true }).optional(),
  }));
  const v = await db.siteVisit.findFirst({
    where: { id: (await ctx.params).id, organizationId: user.organizationId, ...(isManager(user) ? {} : { OR: [{ agentId: user.id }, { lead: leadScope(user) }] }) },
    include: { lead: true },
  });
  if (!v) throw new HttpError(404, "Visit not found");
  const updated = await db.siteVisit.update({
    where: { id: v.id },
    data: {
      status: input.status,
      feedback: input.feedback,
      rating: input.rating,
      scheduledAt: input.scheduledAt ? new Date(input.scheduledAt) : undefined,
      ...(input.status === "checked_in" ? { checkInAt: new Date(), checkInLat: input.lat, checkInLng: input.lng } : {}),
    },
  });
  if (input.status) {
    await logActivity({ organizationId: user.organizationId, leadId: v.leadId, userId: user.id, type: "visit", title: `Visit ${input.status.replace("_", " ")}${input.lat ? " (GPS verified)" : ""}` });
  }
  if (input.status === "completed") {
    if (["NEW", "CONTACTED", "QUALIFIED", "VISIT_SCHEDULED"].includes(v.lead.stage)) await db.lead.update({ where: { id: v.leadId }, data: { stage: "VISITED" } });
    await db.user.update({ where: { id: user.id }, data: { points: { increment: 5 } } });
    await emitEvent(user.organizationId, "visit.completed", { visitId: v.id, leadId: v.leadId });
  }
  return json({ visit: updated });
});
