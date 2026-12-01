import { z } from "zod";
import { route, body, json } from "@/lib/api";
import { createApiKey } from "@/lib/apikey";

export const POST = route("admin", async (req, user) => {
  const { name } = await body(req, z.object({ name: z.string().trim().min(1).max(60) }));
  const { key, raw } = await createApiKey(user.organizationId, name);
  return json({ id: key.id, key: raw }, 201); // raw key shown once
});
