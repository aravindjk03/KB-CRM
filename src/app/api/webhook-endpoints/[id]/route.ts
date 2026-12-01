import { route, json } from "@/lib/api";
import { db } from "@/lib/db";

type Ctx = { params: Promise<{ id: string }> };

export const DELETE = route("admin", async (_req, user, ctx: Ctx) => {
  await db.webhookEndpoint.deleteMany({ where: { id: (await ctx.params).id, organizationId: user.organizationId } });
  return json({ ok: true });
});
