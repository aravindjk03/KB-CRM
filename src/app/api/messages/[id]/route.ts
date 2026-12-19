import { z } from "zod";
import { route, body, json, HttpError } from "@/lib/api";
import { db } from "@/lib/db";
import { leadScope } from "@/lib/auth";
import { INTENTS } from "@/lib/ml/intent";

type Ctx = { params: Promise<{ id: string }> };

/** Agents correct a message's intent; corrections train the agency's model the next night (A1). */
export const PATCH = route("user", async (req, user, ctx: Ctx) => {
  const { intentLabel } = await body(req, z.object({ intentLabel: z.enum(INTENTS) }));
  const m = await db.message.findFirst({ where: { id: (await ctx.params).id, organizationId: user.organizationId, direction: "INBOUND", lead: leadScope(user) } });
  if (!m) throw new HttpError(404, "Message not found");
  await db.message.update({ where: { id: m.id }, data: { intentLabel, intent: intentLabel } });
  return json({ ok: true });
});
