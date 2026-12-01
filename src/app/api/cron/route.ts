import { processDueJobs, scheduleDailyJobs } from "@/lib/jobs";

/**
 * Call every minute from any scheduler (Vercel Schedules, cron, GitHub Actions, uptime pinger):
 *   GET /api/cron  with header  Authorization: Bearer $CRON_SECRET
 * Not needed if you run `npm run worker`.
 */
export async function GET(req: Request) {
  const auth = req.headers.get("authorization");
  if (!process.env.CRON_SECRET || auth !== `Bearer ${process.env.CRON_SECRET}`) return new Response("unauthorized", { status: 401 });
  await scheduleDailyJobs();
  let total = 0;
  const started = Date.now();
  while (Date.now() - started < 50_000) {
    const n = await processDueJobs(25);
    total += n;
    if (n === 0) break;
  }
  return Response.json({ processed: total });
}
