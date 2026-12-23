import { randomBytes } from "crypto";
import { db } from "./db";
import { appUrl } from "./settings";

/** RFC 5545 text escaping. */
function esc(s: string) {
  return s.replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/([,;])/g, "\\$1");
}

/** Folds content lines at 75 octets (RFC 5545 §3.1). */
function fold(line: string) {
  const bytes = Buffer.from(line, "utf8");
  if (bytes.length <= 75) return line;
  const out: string[] = [];
  let cur = "";
  for (const ch of line) {
    if (Buffer.byteLength(cur + ch, "utf8") > (out.length ? 74 : 75)) {
      out.push(cur);
      cur = ch;
    } else cur += ch;
  }
  out.push(cur);
  return out.join("\r\n ");
}

const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

export async function rotateCalendarToken(userId: string) {
  const token = randomBytes(32).toString("hex");
  await db.user.update({ where: { id: userId }, data: { calendarToken: token } });
  return calendarUrl(token);
}

export const calendarUrl = (token: string) => appUrl(`/api/calendar/${token}`);

/** The agent's site visits (theirs, or on their leads) from 30 days ago to 120 days ahead, as iCalendar. */
export async function calendarFeed(token: string): Promise<string | null> {
  if (!/^[a-f0-9]{64}$/.test(token)) return null;
  const user = await db.user.findUnique({ where: { calendarToken: token }, include: { organization: true } });
  if (!user || !user.active) return null;
  const visits = await db.siteVisit.findMany({
    where: {
      organizationId: user.organizationId,
      status: { not: "cancelled" },
      scheduledAt: { gte: new Date(Date.now() - 30 * 86400_000), lte: new Date(Date.now() + 120 * 86400_000) },
      OR: [{ agentId: user.id }, { agentId: null, lead: { assignedToId: user.id } }],
    },
    include: { lead: { select: { id: true, name: true, phoneNormalized: true } }, property: { select: { title: true, address: true, locality: true, city: true } } },
    orderBy: { scheduledAt: "asc" },
    take: 1000,
  });
  const host = new URL(appUrl()).host;
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//PropPulse//Site visits//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${esc(`${user.organization.name} — site visits`)}`,
    "REFRESH-INTERVAL;VALUE=DURATION:PT30M",
  ];
  for (const v of visits) {
    const end = new Date(v.scheduledAt.getTime() + 60 * 60_000);
    const where = v.property ? [v.property.address ?? v.property.locality, v.property.city].filter(Boolean).join(", ") : "";
    lines.push(
      "BEGIN:VEVENT",
      `UID:visit-${v.id}@${host}`,
      `DTSTAMP:${stamp(v.createdAt)}`,
      `DTSTART:${stamp(v.scheduledAt)}`,
      `DTEND:${stamp(end)}`,
      fold(`SUMMARY:${esc(`Site visit: ${v.lead.name}${v.property ? ` — ${v.property.title}` : ""}`)}`),
      ...(where ? [fold(`LOCATION:${esc(where)}`)] : []),
      fold(`DESCRIPTION:${esc(`${v.lead.name}${v.lead.phoneNormalized ? ` · ${v.lead.phoneNormalized}` : ""}\nStatus: ${v.status}\n${appUrl(`/app/leads/${v.lead.id}`)}`)}`),
      `STATUS:${v.status === "scheduled" ? "CONFIRMED" : "TENTATIVE"}`,
      "BEGIN:VALARM",
      "TRIGGER:-PT1H",
      "ACTION:DISPLAY",
      "DESCRIPTION:Site visit in 1 hour",
      "END:VALARM",
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return lines.join("\r\n") + "\r\n";
}
