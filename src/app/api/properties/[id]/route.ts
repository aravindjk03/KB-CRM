import { route, body, json, HttpError } from "@/lib/api";
import { db } from "@/lib/db";
import { enqueue } from "@/lib/queue";
import { propertyPatch } from "../schema";

type Ctx = { params: Promise<{ id: string }> };

async function assertOwnerInOrg(ownerId: string | null | undefined, organizationId: string) {
  if (!ownerId) return;
  const o = await db.propertyOwner.findFirst({ where: { id: ownerId, organizationId }, select: { id: true } });
  if (!o) throw new HttpError(400, "Unknown owner");
}


export const PATCH = route("user", async (req, user, ctx: Ctx) => {
  const id = (await ctx.params).id;
  const p = await db.property.findFirst({ where: { id, organizationId: user.organizationId } });
  if (!p) throw new HttpError(404, "Property not found");
  const input = await body(req, propertyPatch);
  await assertOwnerInOrg(input.ownerId, user.organizationId);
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
