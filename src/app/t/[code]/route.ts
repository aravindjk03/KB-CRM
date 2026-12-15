import { recordOpen } from "@/lib/tracking";

// Link-preview crawlers (WhatsApp, iMessage, Facebook, Slack…) fetch links the moment they're sent.
// Counting those would fire false "buying signal" alerts, so they're redirected without being recorded.
const BOT = /bot|crawl|spider|preview|whatsapp|facebookexternalhit|slack|telegram|twitter|discord|skype|linkedin|embedly|curl\/|wget|python-requests|headless/i;

export async function GET(req: Request, ctx: { params: Promise<{ code: string }> }) {
  const ua = req.headers.get("user-agent") || "";
  const to = await recordOpen((await ctx.params).code, { count: !BOT.test(ua) });
  return Response.redirect(to, 302);
}
