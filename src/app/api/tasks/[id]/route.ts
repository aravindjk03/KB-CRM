import { z } from "zod";
import { route, body, json, HttpError } from "@/lib/api";
import { db } from "@/lib/db";
import { isManager } from "@/lib/auth";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = route("user", async (req, user, ctx: Ctx) => {
  const { done } = await body(req, z.object({ done: z.boolean() }));
  const r = await db.task.updateMany({ where: { id: (await ctx.params).id, organizationId: user.organizationId, ...(isManager(user) ? {} : { userId: user.id }) }, data: { done } });
  if (!r.count) throw new HttpError(404, "Task not found");
  if (done) await db.user.update({ where: { id: user.id }, data: { points: { increment: 1 } } });
  return json({ ok: true });
});
