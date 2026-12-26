import { route, body, json, HttpError } from "@/lib/api";
import { db } from "@/lib/db";
import { enqueue } from "@/lib/queue";
import { propertyInput } from "./schema";


async function assertOwnerInOrg(ownerId: string | null | undefined, organizationId: string) {
  if (!ownerId) return;
  const o = await db.propertyOwner.findFirst({ where: { id: ownerId, organizationId }, select: { id: true } });
  if (!o) throw new HttpError(400, "Unknown owner");
}

export const GET = route("user", async (_req, user) => {
  const properties = await db.property.findMany({ where: { organizationId: user.organizationId }, orderBy: { createdAt: "desc" } });
  return json({ properties });
});

export const POST = route("user", async (req, user) => {
  const input = await body(req, propertyInput);
  await assertOwnerInOrg(input.ownerId, user.organizationId);
  const p = await db.property.create({
    data: { ...input, brochureUrl: input.brochureUrl || null, tourUrl: input.tourUrl || null, organizationId: user.organizationId },
  });
  // New listing → instantly offer to every matching lead
  if (p.status === "AVAILABLE") await enqueue(user.organizationId, "match_property", { propertyId: p.id }, { delaySeconds: 30 });
  return json({ property: p }, 201);
});
