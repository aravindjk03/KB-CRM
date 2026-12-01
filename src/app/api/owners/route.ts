import { z } from "zod";
import { route, body, json } from "@/lib/api";
import { db } from "@/lib/db";

export const POST = route("user", async (req, user) => {
  const input = await body(req, z.object({ name: z.string().trim().min(1).max(100), phone: z.string().max(30).optional(), email: z.string().email().optional().or(z.literal("")) }));
  const owner = await db.propertyOwner.create({ data: { ...input, email: input.email || null, organizationId: user.organizationId } });
  return json({ owner }, 201);
});
