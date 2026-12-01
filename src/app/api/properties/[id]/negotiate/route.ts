import { z } from "zod";
import { route, body, json, HttpError } from "@/lib/api";
import { db } from "@/lib/db";
import { negotiationHelp } from "@/lib/ai-features";

type Ctx = { params: Promise<{ id: string }> };

export const POST = route("user", async (req, user, ctx: Ctx) => {
  const { offer } = await body(req, z.object({ offer: z.coerce.number().int().positive().nullable().optional() }));
  const p = await db.property.findFirst({ where: { id: (await ctx.params).id, organizationId: user.organizationId } });
  if (!p) throw new HttpError(404, "Property not found");
  return json(await negotiationHelp(user.organization, p, offer));
});
