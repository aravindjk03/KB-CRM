import { calendarFeed } from "@/lib/calendar";
import { clientIp, rateLimit } from "@/lib/ratelimit";
import { errorResponse } from "@/lib/api";

type Ctx = { params: Promise<{ token: string }> };

/** Public iCalendar feed; the 256-bit token in the URL is the credential (rotate it to revoke). */
export async function GET(req: Request, ctx: Ctx) {
  try {
    await rateLimit(`ics:${clientIp(req)}`, 120, 3600);
    const ics = await calendarFeed((await ctx.params).token.replace(/\.ics$/, ""));
    if (!ics) return new Response("Not found", { status: 404 });
    return new Response(ics, { headers: { "Content-Type": "text/calendar; charset=utf-8", "Cache-Control": "private, max-age=300", "X-Robots-Tag": "noindex" } });
  } catch (e) {
    return errorResponse(e);
  }
}
