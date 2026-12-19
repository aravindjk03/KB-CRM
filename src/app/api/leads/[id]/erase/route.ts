import { z } from "zod";
import { route, body, json, HttpError } from "@/lib/api";
import { db } from "@/lib/db";
import { requestDeletion } from "@/lib/privacy";
import { clientIp } from "@/lib/ratelimit";

type Ctx = { params: Promise<{ id: string }> };

/** Customer asked the agency to delete their data. Admin-only, irreversible, audited. */
export const POST = route("admin", async (req, user, ctx: Ctx) => {
  await body(req, z.object({ confirm: z.literal(true) }));
  const lead = await db.lead.findFirst({ where: { id: (await ctx.params).id, organizationId: user.organizationId } });
  if (!lead) throw new HttpError(404, "Lead not found");
  if (lead.anonymizedAt) throw new HttpError(409, "Already deleted");
  return json(await requestDeletion(user.organization, lead.id, { type: "user", id: user.id, label: user.email }, "admin", clientIp(req)));
});
