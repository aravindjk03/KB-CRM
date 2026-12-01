import { z } from "zod";
import { route, body, json, HttpError } from "@/lib/api";
import { db } from "@/lib/db";
import { leadScope } from "@/lib/auth";
import { applyVoiceNote } from "@/lib/ai-features";

type Ctx = { params: Promise<{ id: string }> };

export const POST = route("user", async (req, user, ctx: Ctx) => {
  const { text } = await body(req, z.object({ text: z.string().trim().min(3).max(5000) }));
  const lead = await db.lead.findFirst({ where: { id: (await ctx.params).id, ...leadScope(user) } });
  if (!lead) throw new HttpError(404, "Lead not found");
  return json(await applyVoiceNote(user.organization, lead, user.id, text));
});
