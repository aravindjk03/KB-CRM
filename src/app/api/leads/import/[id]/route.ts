import { route, json, HttpError } from "@/lib/api";
import { db } from "@/lib/db";
import { importStatus } from "@/lib/lead-import";
import { csvCell } from "@/lib/privacy";

type Ctx = { params: Promise<{ id: string }> };

/** Progress and result of one background import. `?format=csv` downloads every row that was skipped, with the reason. */
export const GET = route("manager", async (req, user, ctx: Ctx) => {
  const { id } = await ctx.params;
  const imp = await importStatus(user.organizationId, id);
  if (!imp) throw new HttpError(404, "Import not found");
  if (new URL(req.url).searchParams.get("format") !== "csv") return json({ import: imp });
  const errors = await db.leadImportError.findMany({ where: { importId: id }, orderBy: { row: "asc" } });
  const csv = "\uFEFF" + [["row", "reason"], ...errors.map((e) => [e.row, e.error])].map((r) => r.map(csvCell).join(",")).join("\r\n");
  return new Response(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="import-${id}-skipped.csv"`, "Cache-Control": "no-store" } });
});
