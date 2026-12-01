import { z } from "zod";
import { route, body, json } from "@/lib/api";
import { db } from "@/lib/db";

export const POST = route("user", async (req, user) => {
  const input = await body(req, z.object({ title: z.string().trim().min(1).max(300), dueAt: z.string().datetime({ offset: true }).nullable().optional(), leadId: z.string().nullable().optional(), userId: z.string().nullable().optional() }));
  if (input.leadId) await db.lead.findFirstOrThrow({ where: { id: input.leadId, organizationId: user.organizationId } });
  const task = await db.task.create({
    data: { organizationId: user.organizationId, title: input.title, dueAt: input.dueAt ? new Date(input.dueAt) : null, leadId: input.leadId ?? null, userId: input.userId ?? user.id },
  });
  return json({ task }, 201);
});
