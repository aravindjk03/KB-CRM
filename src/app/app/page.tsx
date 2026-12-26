import Link from "next/link";
import { requireUser, isManager, leadScope } from "@/lib/auth";
import { db } from "@/lib/db";
import { Bars, Card, PageHeader, Figures, StageBadge, ScoreBadge, Empty, LINK } from "@/components/ui";
import { activityTitle, clock, dateTime, sourceLabel, timeSpan, today } from "@/components/labels";
import { STAGES, money, timeAgo } from "@/lib/format";
import { getT } from "@/i18n/server";
import { LOCALE } from "@/i18n";
import type { Key } from "@/i18n";
import { aiConfigured } from "@/lib/ai";
import { SetupCard } from "@/components/onboarding/setup-card";
import { Briefing } from "./briefing";
import { NewLead } from "./leads/lead-forms";
import { TaskCheck } from "./tasks/task-check";

export const metadata = { title: "Dashboard" };

const ROW = "flex items-start justify-between gap-3 px-4 py-2.5 text-sm hover:bg-background";

export default async function Dashboard() {
  const user = await requireUser();
  const { t, lang } = await getT();
  const loc = LOCALE[lang];
  const org = user.organization;
  const scope = leadScope(user);
  const day = today(org.timezone);
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  const open = { ...scope, isSpam: false, stage: { notIn: ["CLOSED_WON" as const, "CLOSED_LOST" as const] } };
  const followUps = { ...open, nextFollowUpAt: { lt: day.end } };
  const uncontacted = { ...open, stage: "NEW" as const, lastContactedAt: null };
  const visitScope = { organizationId: org.id, ...(isManager(user) ? {} : { agentId: user.id }) };
  const [due, dueCount, fresh, freshCount, visits, byStage, newThisMonth, hot, hotCount, tasks, activity, aiCalls, won, firstResponses] = await Promise.all([
    db.lead.findMany({ where: followUps, orderBy: { nextFollowUpAt: "asc" }, take: 5 }),
    db.lead.count({ where: followUps }),
    db.lead.findMany({ where: uncontacted, orderBy: [{ score: "desc" }, { createdAt: "desc" }], take: 5 }),
    db.lead.count({ where: uncontacted }),
    db.siteVisit.findMany({ where: { ...visitScope, scheduledAt: { gte: day.start }, status: { in: ["scheduled", "checked_in"] } }, include: { lead: { select: { name: true } }, property: { select: { title: true } } }, orderBy: { scheduledAt: "asc" }, take: 30 }),
    db.lead.groupBy({ by: ["stage"], where: { ...scope, isSpam: false }, _count: true }),
    db.lead.count({ where: { ...scope, createdAt: { gte: monthStart }, isSpam: false } }),
    db.lead.findMany({ where: open, orderBy: [{ score: "desc" }], take: 6 }),
    db.lead.count({ where: { ...open, score: { gte: 75 } } }),
    db.task.findMany({ where: { organizationId: org.id, userId: user.id, done: false }, orderBy: [{ dueAt: { sort: "asc", nulls: "last" } }], take: 6, include: { lead: { select: { id: true, name: true } } } }),
    db.activity.findMany({ where: { organizationId: org.id, ...(isManager(user) ? {} : { lead: scope }) }, orderBy: { createdAt: "desc" }, take: 8, include: { lead: { select: { id: true, name: true } } } }),
    db.call.count({ where: { organizationId: org.id, mode: "ai", createdAt: { gte: monthStart } } }),
    db.lead.aggregate({ where: { organizationId: org.id, stage: { in: ["CLOSED_WON", "BOOKED"] }, updatedAt: { gte: monthStart } }, _sum: { dealValue: true }, _count: true }),
    db.$queryRaw<{ avg_seconds: number | null }[]>`
      SELECT AVG(EXTRACT(EPOCH FROM (m."createdAt" - l."createdAt")))::float AS avg_seconds
      FROM "Lead" l JOIN LATERAL (
        SELECT "createdAt" FROM "Message" WHERE "leadId" = l.id AND direction = 'OUTBOUND' AND status = 'sent' ORDER BY "createdAt" ASC LIMIT 1
      ) m ON true
      WHERE l."organizationId" = ${org.id} AND l."createdAt" >= ${monthStart}`,
  ]);
  const counts = Object.fromEntries(byStage.map((s) => [s.stage, s._count]));
  const avgResp = firstResponses[0]?.avg_seconds;
  const todaysVisits = visits.filter((v) => v.scheduledAt < day.end);
  const nextVisit = visits.find((v) => v.scheduledAt >= day.end);
  const hour = Number(new Intl.DateTimeFormat("en-US", { hour: "numeric", hour12: false, timeZone: org.timezone }).format(new Date())) % 24;
  return (
    <>
      <PageHeader
        eyebrow={new Intl.DateTimeFormat(loc, { weekday: "long", day: "numeric", month: "long", timeZone: org.timezone }).format(new Date())}
        title={t(hour < 12 ? "dash.morning" : hour < 17 ? "dash.afternoon" : "dash.evening", { name: user.name.split(" ")[0] })}
        subtitle={t("dash.subtitle")}
        actions={<NewLead />}
      />
      <SetupCard user={user} />
      <div className="grid items-start gap-4 lg:grid-cols-3" data-tour="today">
        <Card flush title={t("dash.followUps")} count={dueCount} actions={dueCount > 0 && <Link href="/app/leads?view=followup" className={`${LINK} text-xs`}>{t("common.viewAll")}</Link>}>
          {due.length === 0 ? <Empty>{t("dash.noFollowUps")}</Empty> : (
            <ul className="divide-y divide-border">
              {due.map((l) => (
                <li key={l.id}>
                  <Link href={`/app/leads/${l.id}`} className={ROW}>
                    <span className="min-w-0"><span className="block truncate font-medium">{l.name}</span><span className="block truncate text-xs text-muted">{t(`stage.${l.stage}` as Key)}{l.locations[0] && ` · ${l.locations[0]}`}</span></span>
                    <span className={`shrink-0 text-xs ${l.nextFollowUpAt! < day.now ? "font-medium text-rose-700 dark:text-rose-300" : "text-muted"}`}>{l.nextFollowUpAt! < day.start ? t("dash.due", { t: timeAgo(l.nextFollowUpAt, loc) }) : clock(l.nextFollowUpAt!, loc, org.timezone)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card flush title={t("dash.uncontacted")} count={freshCount} actions={freshCount > 0 && <Link href="/app/leads?view=new&sort=score" className={`${LINK} text-xs`}>{t("common.viewAll")}</Link>}>
          {fresh.length === 0 ? <Empty>{t("dash.noUncontacted")}</Empty> : (
            <ul className="divide-y divide-border">
              {fresh.map((l) => (
                <li key={l.id}>
                  <Link href={`/app/leads/${l.id}`} className={ROW}>
                    <span className="min-w-0"><span className="block truncate font-medium">{l.name}</span><span className="block truncate text-xs text-muted">{sourceLabel(t, l.source)} · {timeAgo(l.createdAt, loc)}</span></span>
                    <ScoreBadge score={l.score} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card flush title={t("dash.todaysVisits")} count={todaysVisits.length} actions={<Link href="/app/visits" className={`${LINK} text-xs`}>{t("common.viewAll")}</Link>}>
          {todaysVisits.length === 0 ? (
            <Empty>{t("dash.noVisitsToday")}{nextVisit && <> {t("dash.nextVisit", { name: nextVisit.lead.name, when: dateTime(nextVisit.scheduledAt, loc, org.timezone) })}</>}</Empty>
          ) : (
            <ul className="divide-y divide-border">
              {todaysVisits.slice(0, 5).map((v) => (
                <li key={v.id}>
                  <Link href={`/app/leads/${v.leadId}`} className={ROW}>
                    <span className="min-w-0"><span className="block truncate font-medium">{v.lead.name}</span><span className="block truncate text-xs text-muted">{v.property?.title ?? t("visits.general")}</span></span>
                    <span className="shrink-0 font-medium tabular-nums">{clock(v.scheduledAt, loc, org.timezone)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
      <Briefing aiReady={aiConfigured(org)} />

      <div className="mt-4 grid items-start gap-4 lg:grid-cols-3">
        <Card flush title={t("dash.myTasks")} actions={<Link href="/app/tasks" className={`${LINK} text-xs`}>{t("common.viewAll")}</Link>}>
          {tasks.length === 0 ? <Empty>{t("dash.nothingDue")}</Empty> : (
            <ul className="divide-y divide-border">
              {tasks.map((task) => (
                <li key={task.id} className="flex items-start gap-3 px-4 py-2.5 text-sm">
                  <TaskCheck id={task.id} done={task.done} title={task.title} />
                  <span className="min-w-0">
                    <span className="block">{task.title}</span>
                    <span className="text-xs text-muted">
                      {task.lead && <Link href={`/app/leads/${task.lead.id}`} className="underline decoration-border-strong underline-offset-2 hover:text-foreground">{task.lead.name}</Link>}
                      {task.lead && task.dueAt && " · "}
                      {task.dueAt && <span className={task.dueAt < day.now ? "font-medium text-rose-700 dark:text-rose-300" : ""}>{t("dash.due", { t: timeAgo(task.dueAt, loc) })}</span>}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card flush title={t("dash.hottest")} className="lg:col-span-2" actions={<Link href="/app/leads?sort=score" className={`${LINK} text-xs`}>{t("common.viewAll")}</Link>}>
          {hot.length === 0 ? (
            <Empty action={<Link href="/app/settings?tab=developers" className="btn-secondary">{t("dash.getForm")}</Link>}>{t("dash.noLeads")}</Empty>
          ) : (
            <ul className="divide-y divide-border">
              {hot.map((l) => (
                <li key={l.id}>
                  <Link href={`/app/leads/${l.id}`} className={`${ROW} items-center`}>
                    <span className="min-w-0 flex-1"><span className="block truncate font-medium">{l.name}</span><span className="block truncate text-xs text-muted">{sourceLabel(t, l.source)} · {l.lastContactedAt ? t("dash.lastContact", { t: timeAgo(l.lastContactedAt, loc) }) : t("dash.notContacted")}</span></span>
                    <StageBadge stage={l.stage} /><ScoreBadge score={l.score} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <h2 className="mt-8 mb-3 text-base font-semibold">{t("dash.thisMonth")}</h2>
      <Figures
        items={[
          { label: t("dash.newLeads"), value: newThisMonth, href: "/app/leads" },
          { label: t("dash.hotLeads"), value: hotCount, href: "/app/leads?sort=score" },
          { label: t("dash.avgResponse"), value: avgResp == null ? <span className="text-base font-normal text-muted">{t("dash.noData")}</span> : timeSpan(avgResp, loc) },
          { label: t("dash.aiCalls"), value: aiCalls, href: "/app/calls" },
          { label: t("dash.won"), value: won._count, hint: money(won._sum.dealValue ?? 0, org.currency) },
        ]}
      />
      <div className="mt-4 grid items-start gap-4 lg:grid-cols-3">
        <Card title={t("dash.pipeline")} className="lg:col-span-2" actions={<Link href="/app/pipeline" className={`${LINK} text-xs`}>{t("dash.openBoard")}</Link>}>
          <Bars rows={STAGES.map((s) => ({ key: s, label: t(`stage.${s}` as Key), value: counts[s] ?? 0, href: `/app/leads?stage=${s}` }))} />
        </Card>
        <Card flush title={t("dash.activity")}>
          {activity.length === 0 ? <Empty>{t("dash.noActivity")}</Empty> : (
            <ul className="divide-y divide-border text-sm">
              {activity.map((a) => (
                <li key={a.id} className="px-4 py-2.5">
                  <div>{activityTitle(t, a.title)}</div>
                  <div className="text-xs text-muted">{a.lead && <><Link href={`/app/leads/${a.lead.id}`} className="underline decoration-border-strong underline-offset-2 hover:text-foreground">{a.lead.name}</Link> · </>}{timeAgo(a.createdAt, loc)}</div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
