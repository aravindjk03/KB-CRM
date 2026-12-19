import { z } from "zod";
import { route, body, json, HttpError } from "@/lib/api";
import { db } from "@/lib/db";
import { mergeLeads } from "@/lib/ml/merge";

type Ctx = { params: Promise<{ id: string }> };

/** A6: merge or dismiss a suggested duplicate (managers). */
export const POST = route("manager", async (req, user, ctx: Ctx) => {
  const { action, keep } = await body(req, z.object({ action: z.enum(["merge", "dismiss"]), keep: z.string().optional() }));
  const s = await db.duplicateSuggestion.findFirst({ where: { id: (await ctx.params).id, organizationId: user.organizationId, status: "open" } });
  if (!s) throw new HttpError(404, "Suggestion not found");
  if (action === "dismiss") {
    await db.duplicateSuggestion.update({ where: { id: s.id }, data: { status: "dismissed" } });
    return json({ ok: true });
  }
  const primary = keep === s.leadBId ? s.leadBId : s.leadAId;
  const other = primary === s.leadAId ? s.leadBId : s.leadAId;
  const id = await mergeLeads(user.organizationId, primary, other, { type: "user", id: user.id, label: user.email });
  return json({ ok: true, leadId: id });
});
