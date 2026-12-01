import { route, body, json, HttpError } from "@/lib/api";
import { db } from "@/lib/db";
import { sequenceInput } from "../schema";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = route("manager", async (req, user, ctx: Ctx) => {
  const input = await body(req, sequenceInput.partial());
  const r = await db.sequence.updateMany({ where: { id: (await ctx.params).id, organizationId: user.organizationId }, data: input });
  if (!r.count) throw new HttpError(404, "Sequence not found");
  return json({ ok: true });
});

export const DELETE = route("manager", async (_req, user, ctx: Ctx) => {
  await db.sequence.deleteMany({ where: { id: (await ctx.params).id, organizationId: user.organizationId } });
  return json({ ok: true });
});
