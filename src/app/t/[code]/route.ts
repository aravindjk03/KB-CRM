import { recordOpen } from "@/lib/tracking";

export async function GET(_req: Request, ctx: { params: Promise<{ code: string }> }) {
  const to = await recordOpen((await ctx.params).code);
  return Response.redirect(to, 302);
}
