import { z } from "zod";
import { route, body, json, HttpError } from "@/lib/api";
import { isManager, leadScope } from "@/lib/auth";
import { db } from "@/lib/db";
import { optionalId } from "@/lib/validators";

export const POST = route("user", async (req, user) => {
  const input = await body(req, z.object({ title: z.string().trim().min(1).max(300), dueAt: z.string().datetime({ offset: true }).nullable().optional(), leadId: optionalId, userId: optionalId }));
  if (input.leadId && !(await db.lead.findFirst({ where: { id: input.leadId, ...leadScope(user) } }))) throw new HttpError(404, "Lead not found");
  if (input.userId && input.userId !== user.id) {
    if (!isManager(user)) throw new HttpError(403, "Only managers can assign tasks to others");
    if (!(await db.user.findFirst({ where: { id: input.userId, organizationId: user.organizationId } }))) throw new HttpError(400, "Unknown user");
  }
  const task = await db.task.create({
    data: { organizationId: user.organizationId, title: input.title, dueAt: input.dueAt ? new Date(input.dueAt) : null, leadId: input.leadId ?? null, userId: input.userId ?? user.id },
  });
  return json({ task }, 201);
});
