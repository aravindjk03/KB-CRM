import { route, HttpError } from "@/lib/api";
import { db } from "@/lib/db";
import { leadScope } from "@/lib/auth";
import { exportLead } from "@/lib/privacy";
import { clientIp, rateLimit } from "@/lib/ratelimit";

type Ctx = { params: Promise<{ id: string }> };

/** GET /api/leads/:id/export?format=pdf|csv — managers/admins only (bulk personal data). */
export const GET = route("manager", async (req, user, ctx: Ctx) => {
  await rateLimit(`export:${user.id}`, 60, 3600);
  const format = new URL(req.url).searchParams.get("format");
  if (format !== "pdf" && format !== "csv") throw new HttpError(400, "format must be pdf or csv");
  const lead = await db.lead.findFirst({ where: { id: (await ctx.params).id, ...leadScope(user) } });
  if (!lead) throw new HttpError(404, "Lead not found");
  const file = await exportLead(user.organization, lead.id, format, { type: "user", id: user.id, label: user.email }, clientIp(req));
  if (!file) throw new HttpError(404, "Lead not found");
  return new Response(new Uint8Array(file.body), {
    headers: { "Content-Type": file.contentType, "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(file.filename)}`, "Cache-Control": "no-store" },
  });
});
