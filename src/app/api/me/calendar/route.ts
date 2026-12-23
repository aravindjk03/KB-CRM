import { route, json } from "@/lib/api";
import { db } from "@/lib/db";
import { calendarUrl, rotateCalendarToken } from "@/lib/calendar";

/** The signed-in user's private calendar-feed URL (create / rotate / revoke). */
export const GET = route("user", async (_req, user) => {
  const u = await db.user.findUniqueOrThrow({ where: { id: user.id }, select: { calendarToken: true } });
  return json({ url: u.calendarToken ? calendarUrl(u.calendarToken) : null });
});

export const POST = route("user", async (_req, user) => json({ url: await rotateCalendarToken(user.id) }));

export const DELETE = route("user", async (_req, user) => {
  await db.user.update({ where: { id: user.id }, data: { calendarToken: null } });
  return json({ url: null });
});
