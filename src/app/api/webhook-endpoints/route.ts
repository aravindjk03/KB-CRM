import { z } from "zod";
import { route, body, json } from "@/lib/api";
import { db } from "@/lib/db";
import { randomToken } from "@/lib/crypto";

export const POST = route("admin", async (req, user) => {
  const input = await body(req, z.object({ url: z.string().url().startsWith("https://"), events: z.array(z.string()).default(["*"]) }));
  const ep = await db.webhookEndpoint.create({ data: { ...input, organizationId: user.organizationId, secret: `whsec_${randomToken(24)}` } });
  return json({ endpoint: ep }, 201);
});
