import { z } from "zod";
import { route, body, json, HttpError } from "@/lib/api";
import { db } from "@/lib/db";
import { leadScope } from "@/lib/auth";
import { placeAiCall, placeBridgeCall } from "@/lib/voice";

type Ctx = { params: Promise<{ id: string }> };

export const POST = route("user", async (req, user, ctx: Ctx) => {
  const { mode } = await body(req, z.object({ mode: z.enum(["ai", "bridge"]) }));
  const lead = await db.lead.findFirst({ where: { id: (await ctx.params).id, ...leadScope(user) } });
  if (!lead) throw new HttpError(404, "Lead not found");
  if (lead.doNotContact || !lead.consentCall) throw new HttpError(400, "This lead has opted out of calls");
  try {
    const call = mode === "ai" ? await placeAiCall(user.organization, lead) : await placeBridgeCall(user.organization, user, lead);
    if (!call) throw new HttpError(400, "Call not placed (lead closed, spam, or missing phone)");
    if (mode === "bridge") await db.user.update({ where: { id: user.id }, data: { points: { increment: 1 } } });
    return json({ call });
  } catch (e) {
    if (e instanceof HttpError) throw e;
    throw new HttpError(400, e instanceof Error ? e.message : "Call failed");
  }
});
