import { z } from "zod";
import { route, body, json, HttpError } from "@/lib/api";
import { db } from "@/lib/db";
import { leadScope } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { applyExtraction } from "@/lib/ml/automate";

type Ctx = { params: Promise<{ id: string }> };

export const POST = route("user", async (req, user, ctx: Ctx) => {
  const { text } = await body(req, z.object({ text: z.string().trim().min(1).max(5000) }));
  const lead = await db.lead.findFirst({ where: { id: (await ctx.params).id, ...leadScope(user) } });
  if (!lead) throw new HttpError(404, "Lead not found");
  const a = await logActivity({ organizationId: user.organizationId, leadId: lead.id, userId: user.id, type: "note", title: "Note", body: text });
  const filled = await applyExtraction(user.organization, lead, text, "note", user.id);
  return json({ activity: a, filled }, 201);
});
