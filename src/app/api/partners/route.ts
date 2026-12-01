import { z } from "zod";
import { route, body, json } from "@/lib/api";
import { db } from "@/lib/db";

export const POST = route("manager", async (req, user) => {
  const input = await body(req, z.object({ name: z.string().trim().min(1).max(100), company: z.string().max(100).optional(), phone: z.string().max(30).optional(), email: z.string().email().optional().or(z.literal("")), commissionPct: z.coerce.number().min(0).max(20).default(1) }));
  const partner = await db.channelPartner.create({ data: { ...input, email: input.email || null, organizationId: user.organizationId } });
  return json({ partner }, 201);
});
