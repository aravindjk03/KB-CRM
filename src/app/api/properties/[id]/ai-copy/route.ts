import { route, json, HttpError } from "@/lib/api";
import { db } from "@/lib/db";
import { writeListing } from "@/lib/ai-features";

type Ctx = { params: Promise<{ id: string }> };

export const POST = route("user", async (_req, user, ctx: Ctx) => {
  const p = await db.property.findFirst({ where: { id: (await ctx.params).id, organizationId: user.organizationId } });
  if (!p) throw new HttpError(404, "Property not found");
  return json(await writeListing(user.organization, p));
});
