import Link from "next/link";
import { requireUser, leadScope } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card, PageHeader, Stat, StageBadge, ScoreBadge, Empty } from "@/components/ui";
import { STAGES, STAGE_LABEL, money, timeAgo } from "@/lib/format";
import { aiConfigured } from "@/lib/ai";
import { twilioConfigured } from "@/lib/providers/twilio";
import { Briefing } from "./briefing";
import { TaskCheck } from "./tasks/task-check";

export const metadata = { title: "Dashboard" };

export default async function Dashboard() {
  const user = await requireUser();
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
    { done: twilioConfigured(org), label: "Connect Twilio for AI calls, WhatsApp & SMS", href: "/app/settings?tab=integrations" },
    { done: aiConfigured(org), label: "Connect AI (Anthropic API key)", href: "/app/settings?tab=integrations" },
    { done: (await db.property.count({ where: { organizationId: org.id } })) > 0, label: "Add your first property", href: "/app/properties" },
    { done: (await db.user.count({ where: { organizationId: org.id } })) > 1, label: "Invite your team", href: "/app/settings?tab=team" },
  ];

  return (
    <>
      <PageHeader title={`Good ${new Date().getHours() < 12 ? "morning" : new Date().getHours() < 17 ? "afternoon" : "evening"}, ${user.name.split(" ")[0]}`} subtitle="Here's what needs your attention today." />
      {setup.some((s) => !s.done) && (
        <Card title="Finish setting up" className="mb-6">
          <ul className="grid gap-2 sm:grid-cols-2">
            {setup.map((s) => (
              <li key={s.label}>
                <Link href={s.href} className="flex items-center gap-2 text-sm hover:text-brand">
                  <span className={s.done ? "text-emerald-600" : "text-muted"}>{s.done ? "✔" : "○"}</span>
                  <span className={s.done ? "text-muted line-through" : ""}>{s.label}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label="New leads this month" value={newThisMonth} href="/app/leads" />
        <Stat label="Hot leads (score 75+)" value={hot.filter((l) => l.score >= 75).length} hint="call these first" href="/app/leads?sort=score" />
        <Stat label="Upcoming visits" value={visits.length} href="/app/visits" />
        <Stat label="AI calls this month" value={aiCalls} href="/app/calls" />
        <Stat label="Won/booked this month" value={won._count} hint={money(won._sum.dealValue ?? 0, org.currency)} />
      </div>
      <p className="mt-2 text-xs text-muted">
        Avg. first response this month: {avgResp == null ? "—" : avgResp < 120 ? `${Math.round(avgResp)} sec` : `${Math.round(avgResp / 60)} min`} · the faster, the more you close.
      </p>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Briefing aiReady={aiConfigured(org)} />
          <Card title="Pipeline" actions={<Link href="/app/pipeline" className="text-xs text-brand">Open board →</Link>}>
            <div className="space-y-2">
              {STAGES.map((s) => (
                <Link key={s} href={`/app/leads?stage=${s}`} className="flex items-center gap-3 text-sm">
                  <span className="w-28 shrink-0 text-muted">{STAGE_LABEL[s]}</span>
                  <span className="h-2 flex-1 overflow-hidden rounded-full bg-background">
                    <span className="block h-full rounded-full bg-brand" style={{ width: `${total ? ((counts[s] ?? 0) / total) * 100 : 0}%` }} />
                  </span>
                  <span className="w-8 text-right tabular-nums">{counts[s] ?? 0}</span>
                </Link>
              ))}
            </div>
          </Card>
          <Card title="Hottest open leads">
            {hot.length === 0 ? (
              <Empty>No open leads yet. Share your capture form or add the website widget.</Empty>
            ) : (
              <ul className="divide-y divide-border">
                {hot.map((l) => (
                  <li key={l.id}>
                    <Link href={`/app/leads/${l.id}`} className="flex items-center justify-between gap-3 py-2.5 text-sm hover:text-brand">
                      <span className="min-w-0">
                        <span className="font-medium">{l.name}</span>
                        <span className="ml-2 text-xs text-muted">{l.source} · last contact {timeAgo(l.lastContactedAt)}</span>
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
          <Card title="My tasks" actions={<Link href="/app/tasks" className="text-xs text-brand">All →</Link>}>
            {tasks.length === 0 ? <p className="text-sm text-muted">Nothing due. 🎉</p> : (
              <ul className="space-y-2">
                {tasks.map((t) => (
                  <li key={t.id} className="flex items-start gap-2 text-sm">
                    <TaskCheck id={t.id} done={t.done} />
                    <span className="min-w-0">
                      <span>{t.title}</span>
                      <span className="block text-xs text-muted">
                        {t.lead && <Link href={`/app/leads/${t.lead.id}`} className="text-brand">{t.lead.name}</Link>} {t.dueAt && <>· due {timeAgo(t.dueAt)}</>}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card title="Upcoming site visits">
            {visits.length === 0 ? <p className="text-sm text-muted">No visits booked.</p> : (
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
          <Card title="Live activity">
            <ul className="space-y-3 text-sm">
              {activity.map((a) => (
                <li key={a.id}>
                  <div>{a.title}</div>
                  <div className="text-xs text-muted">{a.lead && <Link href={`/app/leads/${a.lead.id}`} className="text-brand">{a.lead.name}</Link>} · {timeAgo(a.createdAt)}</div>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </>
  );
}
