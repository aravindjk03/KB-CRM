import Link from "next/link";
import { requireUser, isManager } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader, Badge, Empty, Card, Rating } from "@/components/ui";
import { clock, dateTime, label, today } from "@/components/labels";
import { VisitActions } from "./visit-actions";
import { CalendarFeed } from "../deals/calendar-feed";
import { getT } from "@/i18n/server";
import { LOCALE } from "@/i18n";

export const metadata = { title: "Site visits" };

export default async function VisitsPage() {
  const user = await requireUser();
  const { t, lang } = await getT();
  const loc = LOCALE[lang];
  const org = user.organization;
  const [visits, me] = await Promise.all([
    db.siteVisit.findMany({
      where: { organizationId: org.id, ...(isManager(user) ? {} : { agentId: user.id }) },
      orderBy: { scheduledAt: "desc" },
      include: { lead: true, property: true, agent: { select: { name: true } } },
      take: 300,
    }),
    db.user.findUniqueOrThrow({ where: { id: user.id }, select: { calendarToken: true } }),
  ]);
  const day = today(org.timezone);
  const upcoming = visits.filter((v) => (v.scheduledAt >= new Date(day.now.getTime() - 6 * 3600_000) && v.status === "scheduled") || v.status === "checked_in").reverse();
  const unresolved = visits.filter((v) => v.status === "scheduled" && !upcoming.includes(v));
  const past = visits.filter((v) => !upcoming.includes(v) && !unresolved.includes(v)).slice(0, 50);
  const dayAndTime = (d: Date) => new Intl.DateTimeFormat(loc, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: org.timezone }).format(d);
  const groups = [
    { title: t("visits.unresolved"), items: unresolved, time: dayAndTime, overdue: true },
    { title: t("visits.today"), items: upcoming.filter((v) => v.scheduledAt < day.end), time: (d: Date) => clock(d, loc, org.timezone) },
    { title: t("visits.upcoming"), items: upcoming.filter((v) => v.scheduledAt >= day.end), time: dayAndTime },
  ];
  return (
    <>
      <PageHeader title={t("visits.title")} subtitle={t("visits.subtitle")} actions={<CalendarFeed hasFeed={Boolean(me.calendarToken)} />} />
      <div className="space-y-4" data-tour="visits-upcoming">
        {upcoming.length === 0 && <div className="card"><Empty action={<Link href="/app/leads" className="btn-secondary">{t("common.openLeads")}</Link>}>{t("visits.none")}</Empty></div>}
        {groups.filter((g) => g.items.length > 0).map((g) => (
          <Card key={g.title} flush title={g.title} count={g.items.length}>
            <ul className="divide-y divide-border">
              {g.items.map((v) => (
                <li key={v.id} className="flex flex-col gap-3 px-4 py-3 text-sm sm:flex-row sm:items-center">
                  <span className="shrink-0 font-semibold tabular-nums sm:w-52">{g.time(v.scheduledAt)}</span>
                  <div className="min-w-0 flex-1">
                    <Link href={`/app/leads/${v.leadId}`} className="font-medium hover:underline">{v.lead.name}</Link>
                    <div className="text-xs text-muted">{v.property ? `${v.property.title}, ${v.property.locality}` : t("visits.general")} · {v.agent?.name ?? t("common.unassigned")}</div>
                  </div>
                  <span className="flex flex-wrap gap-1.5 empty:hidden">
                    {v.status === "checked_in" && <Badge tone="green">{t("visits.checkedIn")}</Badge>}
                    {!g.overdue && v.noShowRisk != null && v.noShowRisk >= 0.35 && <Badge tone={v.noShowRisk >= 0.5 ? "red" : "amber"}>{t("ml.noshow")} {Math.round(v.noShowRisk * 100)}%</Badge>}
                  </span>
                  <VisitActions id={v.id} status={v.status} overdue={g.overdue} />
                </li>
              ))}
            </ul>
          </Card>
        ))}
        <Card flush title={t("visits.past")} count={past.length}>
          {past.length === 0 ? <Empty>{t("visits.noPast")}</Empty> : (
            <ul className="divide-y divide-border text-sm">
              {past.map((v) => (
                <li key={v.id} className="flex flex-col gap-x-4 gap-y-1 px-4 py-2.5 sm:flex-row sm:items-start">
                  <span className="shrink-0 text-muted tabular-nums sm:w-52">{dateTime(v.scheduledAt, loc, org.timezone)}</span>
                  <div className="min-w-0 flex-1"><Link className="font-medium hover:underline" href={`/app/leads/${v.leadId}`}>{v.lead.name}</Link>{v.feedback && <div className="text-xs text-muted">{v.feedback}</div>}</div>
                  <span className="flex items-center gap-3">{v.rating && <Rating value={v.rating} />}<Badge tone={v.status === "completed" ? "green" : v.status === "no_show" ? "red" : "gray"}>{label(t, "visitStatus", v.status)}</Badge></span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
