import Link from "next/link";
import { requireUser, leadScope } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card, PageHeader, Stat, StageBadge, ScoreBadge, Empty } from "@/components/ui";
import { STAGES, money, timeAgo } from "@/lib/format";
import { getT } from "@/i18n/server";
import { LOCALE } from "@/i18n";
import { Activity, CalendarCheck2, CheckCircle2, Circle, Flame, ListTodo, PhoneCall, Trophy, UserPlus, BarChart3 } from "lucide-react";
import type { Key } from "@/i18n";
import { aiConfigured } from "@/lib/ai";
import { twilioConfigured } from "@/lib/providers/twilio";
import { Briefing } from "./briefing";
import { TaskCheck } from "./tasks/task-check";

export const metadata = { title: "Dashboard" };

export default async function Dashboard() {
  const user = await requireUser();
  const { t, lang } = await getT();
  const loc = LOCALE[lang];
  const org = user.organization;
  const scope = leadScope(user);
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  const [byStage, newThisMonth, hot, visits, tasks, activity, aiCalls, won, firstResponses] = await Promise.all([
    db.lead.groupBy({ by: ["stage"], where: { ...scope, isSpam: false }, _count: true }),
    db.lead.count({ where: { ...scope, createdAt: { gte: monthStart }, isSpam: false } }),
    db.lead.findMany({ where: { ...scope, isSpam: false, stage: { notIn: ["CLOSED_WON", "CLOSED_LOST"] } }, orderBy: [{ score: "desc" }], take: 6 }),
    db.siteVisit.findMany({ where: { organizationId: org.id, scheduledAt: { gte: new Date() }, status: "scheduled" }, include: { lead: true, property: true }, orderBy: { scheduledAt: "asc" }, take: 5 }),
    db.task.findMany({ where: { organizationId: org.id, userId: user.id, done: false }, orderBy: [{ dueAt: { sort: "asc", nulls: "last" } }], take: 6, include: { lead: { select: { id: true, name: true } } } }),
    db.activity.findMany({ where: { organizationId: org.id }, orderBy: { createdAt: "desc" }, take: 10, include: { lead: { select: { id: true, name: true } } } }),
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
  const total = byStage.reduce((a, s) => a + s._count, 0);
  const avgResp = firstResponses[0]?.avg_seconds;
  const setup = [
    { done: twilioConfigured(org), label: t("dash.setupTwilio"), href: "/app/settings?tab=integrations" },
    { done: aiConfigured(org), label: t("dash.setupAi"), href: "/app/settings?tab=integrations" },
    { done: (await db.property.count({ where: { organizationId: org.id } })) > 0, label: t("dash.setupProperty"), href: "/app/properties" },
    { done: (await db.user.count({ where: { organizationId: org.id } })) > 1, label: t("dash.setupTeam"), href: "/app/settings?tab=team" },
  ];

  const hour = Number(new Intl.DateTimeFormat("en-US", { hour: "numeric", hour12: false, timeZone: org.timezone }).format(new Date())) % 24;
  return (
    <>
      <PageHeader
        eyebrow={new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: org.timezone }).format(new Date())}
        title={t(hour < 12 ? "dash.morning" : hour < 17 ? "dash.afternoon" : "dash.evening", { name: user.name.split(" ")[0] })}
        subtitle={t("dash.subtitle")}
      />
      {setup.some((s) => !s.done) && (
        <Card title={`${t("dash.setup")} · ${setup.filter((s) => s.done).length}/${setup.length}`} className="mb-6">
          <div className="mb-4 h-1.5 overflow-hidden rounded-full bg-background"><div className="h-full rounded-full bg-brand" style={{ width: `${(setup.filter((s) => s.done).length / setup.length) * 100}%` }} /></div>
          <ul className="grid gap-2.5 sm:grid-cols-2">
            {setup.map((s) => (
              <li key={s.label}>
                <Link href={s.href} className="flex items-center gap-2.5 text-sm hover:text-brand">
                  {s.done ? <CheckCircle2 className="h-4 w-4 text-emerald-700 dark:text-emerald-300" /> : <Circle className="h-4 w-4 text-muted" />}
                  <span className={s.done ? "text-muted line-through" : ""}>{s.label}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <div className="grid grid-cols-2 gap-3 *:last:col-span-2 lg:grid-cols-5 lg:*:last:col-span-1">
        <Stat icon={UserPlus} tone="blue" label={t("dash.newLeads")} value={newThisMonth} href="/app/leads" />
        <Stat icon={Flame} tone="red" label={t("dash.hotLeads")} value={hot.filter((l) => l.score >= 75).length} hint={t("dash.hotHint")} href="/app/leads?sort=score" />
        <Stat icon={CalendarCheck2} tone="amber" label={t("dash.upcomingVisits")} value={visits.length} href="/app/visits" />
        <Stat icon={PhoneCall} tone="violet" label={t("dash.aiCalls")} value={aiCalls} href="/app/calls" />
        <Stat icon={Trophy} tone="green" label={t("dash.won")} value={won._count} hint={money(won._sum.dealValue ?? 0, org.currency)} />
      </div>
      <p className="mt-2 text-xs text-muted">{t("dash.avgResponse", { v: avgResp == null ? "—" : avgResp < 120 ? `${Math.round(avgResp)}s` : `${Math.round(avgResp / 60)}m` })}</p>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Briefing aiReady={aiConfigured(org)} />
          <Card icon={BarChart3} title={t("dash.pipeline")} actions={<Link href="/app/pipeline" className="text-xs font-medium text-brand">{t("dash.openBoard")} →</Link>}>
            <div className="space-y-2">
              {STAGES.map((s) => (
                <Link key={s} href={`/app/leads?stage=${s}`} className="flex items-center gap-3 text-sm">
                  <span className="w-32 shrink-0 truncate text-muted">{t(`stage.${s}` as Key)}</span>
                  <span className="h-2 flex-1 overflow-hidden rounded-full bg-background">
                    <span className="block h-full rounded-full bg-brand" style={{ width: `${total ? ((counts[s] ?? 0) / total) * 100 : 0}%` }} />
                  </span>
                  <span className="w-8 text-right tabular-nums">{counts[s] ?? 0}</span>
                </Link>
              ))}
            </div>
          </Card>
          <Card icon={Flame} title={t("dash.hottest")}>
            {hot.length === 0 ? (
              <Empty>{t("dash.noLeads")}</Empty>
            ) : (
              <ul className="divide-y divide-border">
                {hot.map((l) => (
                  <li key={l.id}>
                    <Link href={`/app/leads/${l.id}`} className="flex items-center justify-between gap-3 py-2.5 text-sm hover:text-brand">
                      <span className="min-w-0">
                        <span className="font-medium">{l.name}</span>
                        <span className="ml-2 text-xs text-muted">{l.source} · {t("dash.lastContact", { t: timeAgo(l.lastContactedAt, loc) })}</span>
                      </span>
                      <span className="flex shrink-0 gap-2"><StageBadge stage={l.stage} /><ScoreBadge score={l.score} /></span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
        <div className="space-y-6">
          <Card icon={ListTodo} title={t("dash.myTasks")} actions={<Link href="/app/tasks" className="text-xs font-medium text-brand">{t("common.viewAll")} →</Link>}>
            {tasks.length === 0 ? <p className="text-sm text-muted">{t("dash.nothingDue")}</p> : (
              <ul className="space-y-2">
                {tasks.map((task) => (
                  <li key={task.id} className="flex items-start gap-2 text-sm">
                    <TaskCheck id={task.id} done={task.done} title={task.title} />
                    <span className="min-w-0">
                      <span>{task.title}</span>
                      <span className="block text-xs text-muted">
                        {task.lead && <Link href={`/app/leads/${task.lead.id}`} className="text-brand underline decoration-brand/30 underline-offset-2">{task.lead.name}</Link>} {task.dueAt && <>· {t("dash.due", { t: timeAgo(task.dueAt, loc) })}</>}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card icon={CalendarCheck2} title={t("dash.upcomingVisitsTitle")}>
            {visits.length === 0 ? <p className="text-sm text-muted">{t("dash.noVisits")}</p> : (
              <ul className="space-y-3 text-sm">
                {visits.map((v) => (
                  <li key={v.id}>
                    <Link href={`/app/leads/${v.leadId}`} className="font-medium hover:text-brand">{v.lead.name}</Link>
                    <div className="text-xs text-muted">{v.scheduledAt.toLocaleString("en-IN", { timeZone: org.timezone, dateStyle: "medium", timeStyle: "short" })}{v.property ? ` · ${v.property.title}` : ""}</div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card icon={Activity} title={t("dash.activity")}>
            <ul className="space-y-3 text-sm">
              {activity.map((a) => (
                <li key={a.id}>
                  <div>{a.title}</div>
                  <div className="text-xs text-muted">{a.lead && <Link href={`/app/leads/${a.lead.id}`} className="text-brand underline decoration-brand/30 underline-offset-2">{a.lead.name}</Link>} · {timeAgo(a.createdAt, loc)}</div>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </>
  );
}
