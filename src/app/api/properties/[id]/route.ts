import { route, body, json, HttpError } from "@/lib/api";
import { db } from "@/lib/db";
import { enqueue } from "@/lib/jobs";
import { propertyInput } from "../schema";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = route("user", async (req, user, ctx: Ctx) => {
  const id = (await ctx.params).id;
  const p = await db.property.findFirst({ where: { id, organizationId: user.organizationId } });
  if (!p) throw new HttpError(404, "Property not found");
  const input = await body(req, propertyInput.partial());
  const priceDrop = input.price != null && input.price < p.price;
  const updated = await db.property.update({
    where: { id },
    data: {
      ...input,
      ...(input.brochureUrl === "" ? { brochureUrl: null } : {}),
      ...(input.tourUrl === "" ? { tourUrl: null } : {}),
      ...(priceDrop ? { previousPrice: p.price } : {}),
    },
  });
  if (priceDrop && updated.status === "AVAILABLE") await enqueue(user.organizationId, "match_property", { propertyId: id, priceDrop: true });
  return json({ property: updated });
});

export const DELETE = route("manager", async (_req, user, ctx: Ctx) => {
  const id = (await ctx.params).id;
  const r = await db.property.deleteMany({ where: { id, organizationId: user.organizationId } });
  if (!r.count) throw new HttpError(404, "Property not found");
  return json({ ok: true });
});
