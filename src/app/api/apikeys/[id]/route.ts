import { route, json } from "@/lib/api";
import { db } from "@/lib/db";

type Ctx = { params: Promise<{ id: string }> };

export const DELETE = route("admin", async (_req, user, ctx: Ctx) => {
  await db.apiKey.updateMany({ where: { id: (await ctx.params).id, organizationId: user.organizationId }, data: { revokedAt: new Date() } });
  return json({ ok: true });
});
