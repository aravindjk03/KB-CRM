import { z } from "zod";
import { route, body, json } from "@/lib/api";
import { db } from "@/lib/db";
import { randomToken } from "@/lib/crypto";
import { assertPublicHttpsUrl } from "@/lib/net";

export const POST = route("admin", async (req, user) => {
  const input = await body(req, z.object({ url: z.string().url().max(2000), events: z.array(z.string().max(40)).max(20).default(["*"]) }));
  await assertPublicHttpsUrl(input.url, "Webhook URL");
  const ep = await db.webhookEndpoint.create({ data: { ...input, organizationId: user.organizationId, secret: `whsec_${randomToken(24)}` } });
  return json({ endpoint: ep }, 201);
});
