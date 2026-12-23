import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser, leadScope, isManager } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card, StageBadge, ScoreBadge, Badge, Empty } from "@/components/ui";
import { money, timeAgo } from "@/lib/format";
import { appUrl } from "@/lib/settings";
import { matchScore } from "@/lib/matching";
import { CopyField } from "@/components/client";
import { getT } from "@/i18n/server";
import { LOCALE } from "@/i18n";
import { Bot, CalendarCheck2, Clock, FileText, Gift, Home, Landmark, ListTodo, Phone, TrendingUp, UserRound } from "lucide-react";
import { DealList, Documents, NewDeal, type DealView } from "./deals-client";
import { LeadActions, LeadEditor, NoteBox, ShareProperty } from "./lead-client";
import { Duplicates, Messages, PrivacyActions, WinChance } from "./lead-extras";
import { isAdmin } from "@/lib/auth";
import { NewTask } from "../../tasks/new-task";
import { TaskCheck } from "../../tasks/task-check";

type Turn = { role: string; text: string };

export default async function LeadPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ duplicate?: string }> }) {
  const user = await requireUser();
  const { t, lang } = await getT();
  const loc = LOCALE[lang];
  const { id } = await params;
  const { duplicate } = await searchParams;
  const org = user.organization;
  const lead = await db.lead.findFirst({
    where: { id, ...leadScope(user) },
    include: {
      assignedTo: true,
      partner: true,
      referredBy: { select: { id: true, name: true } },
      referrals: { select: { id: true, name: true, stage: true } },
      activities: { orderBy: { createdAt: "desc" }, take: 100, include: { user: { select: { name: true } } } },
      calls: { orderBy: { createdAt: "desc" }, take: 10 },
      visits: { orderBy: { scheduledAt: "desc" }, include: { property: true } },
      tasks: { orderBy: [{ done: "asc" }, { createdAt: "desc" }], take: 20 },
      interests: { include: { property: true }, orderBy: { matchScore: "desc" } },
    },
  });
  if (!lead) notFound();
  const [dups, inbound] = await Promise.all([
    db.duplicateSuggestion.findMany({ where: { organizationId: org.id, status: "open", OR: [{ leadAId: lead.id }, { leadBId: lead.id }] }, take: 5 }),
    db.message.findMany({ where: { leadId: lead.id, direction: "INBOUND" }, orderBy: { createdAt: "desc" }, take: 8 }),
  ]);
  const others = await db.lead.findMany({ where: { id: { in: dups.map((d) => (d.leadAId === lead.id ? d.leadBId : d.leadAId)) } }, select: { id: true, name: true, phoneNormalized: true } });
  const dupItems = dups.flatMap((d) => {
    const o = others.find((x) => x.id === (d.leadAId === lead.id ? d.leadBId : d.leadAId));
    return o ? [{ id: d.id, other: { id: o.id, name: o.name, phone: o.phoneNormalized }, score: d.score, reasons: d.reasons, keepId: lead.id }] : [];
  });
  const [agents, properties, opens] = await Promise.all([
    isManager(user) ? db.user.findMany({ where: { organizationId: org.id, active: true }, select: { id: true, name: true } }) : Promise.resolve([]),
    db.property.findMany({ where: { organizationId: org.id, status: "AVAILABLE" }, take: 300 }),
    db.trackingLink.aggregate({ where: { leadId: lead.id }, _sum: { opens: true } }),
  ]);
  const [deals, docs] = await Promise.all([
    db.deal.findMany({
      where: { leadId: lead.id, organizationId: org.id },
      include: { property: { select: { id: true, title: true } }, owner: { select: { name: true } }, payments: { orderBy: [{ dueDate: "asc" }, { createdAt: "asc" }] }, commissions: { include: { user: { select: { name: true } }, partner: { select: { name: true } } } } },
      orderBy: { createdAt: "desc" },
    }),
    db.document.findMany({ where: { leadId: lead.id, organizationId: org.id }, select: { id: true, filename: true, kind: true, size: true, createdAt: true, uploadedById: true, uploadedBy: { select: { name: true } } }, orderBy: { createdAt: "desc" }, take: 100 }),
  ]);
  const dealViews: DealView[] = deals.map((d) => ({
    id: d.id, title: d.title, kind: d.kind, stage: d.stage, value: d.value, bookingAmount: d.bookingAmount,
    expectedCloseDate: d.expectedCloseDate?.toISOString() ?? null, property: d.property, owner: d.owner,
    payments: d.payments.map((p) => ({ id: p.id, label: p.label, amount: p.amount, dueDate: p.dueDate?.toISOString() ?? null, paidAt: p.paidAt?.toISOString() ?? null, reference: p.reference })),
    // agents only see their own commission line
    commissions: d.commissions.filter((c) => isManager(user) || c.userId === user.id).map((c) => ({ id: c.id, pct: c.pct, amount: c.amount, status: c.status, who: c.user?.name ?? c.partner?.name ?? "—" })),
  }));
  const docViews = docs.map((d) => ({ id: d.id, filename: d.filename, kind: d.kind, size: d.size, createdAt: d.createdAt.toISOString(), uploadedBy: d.uploadedBy?.name ?? null, canDelete: isManager(user) || d.uploadedById === user.id }));
  const suggestions = properties
    .map((p) => ({ p, s: matchScore(lead, p) }))
    .filter((x) => x.s >= 50 && !lead.interests.some((i) => i.propertyId === x.p.id))
    .sort((a, b) => b.s - a.s)
    .slice(0, 4);

  return (
    <>
      {duplicate && <div className="mb-4 rounded-lg bg-amber-100 p-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">{t("lead.duplicate")}</div>}
      <div className="mb-6 flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
        <div className="min-w-0">
          <Link href="/app/leads" className="text-xs font-medium text-muted hover:text-brand">← {t("nav.leads")}</Link>
          <h1 className="mt-1 flex flex-wrap items-center gap-2 text-2xl font-semibold tracking-tight">
            {lead.name} <StageBadge stage={lead.stage} /> <ScoreBadge score={lead.score} />
            {lead.isSpam && <Badge tone="red">{t("lead.possibleSpam")}</Badge>}
            {lead.doNotContact && <Badge tone="red">{t("leads.dnc")}</Badge>}
          </h1>
          <p className="mt-1 text-sm text-muted">
            {lead.phoneNormalized ?? lead.phone ?? t("lead.noPhone")} · {lead.email ?? t("lead.noEmail")} · {t("lead.via", { source: lead.source })}
            {lead.partner && <> · {t("lead.partner")} <b>{lead.partner.name}</b></>}
            {lead.referredBy && <> · {t("lead.referredBy")} <Link className="text-brand" href={`/app/leads/${lead.referredBy.id}`}>{lead.referredBy.name}</Link></>}
            {" · "}{t("lead.added", { t: timeAgo(lead.createdAt, loc) })}
          </p>
          {lead.scoreReason && (
            <details className="mt-1.5 text-xs text-muted">
              <summary className="cursor-pointer select-none font-medium text-brand marker:text-brand">{t("lead.scoreWhyShort")}</summary>
              <p className="mt-1 max-w-2xl">{lead.scoreReason}</p>
            </details>
          )}
        </div>
        <LeadActions lead={{ id: lead.id, name: lead.name, phone: lead.phoneNormalized, email: lead.email }} />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {isManager(user) && <Duplicates items={dupItems} />}
          <NoteBox leadId={lead.id} />
          <Messages items={inbound.map((m) => ({ id: m.id, body: m.body, at: m.createdAt.toISOString(), channel: m.channel, intent: m.intentLabel ?? m.intent, score: m.intentScore, labelled: Boolean(m.intentLabel) }))} />
          <Card icon={Clock} title={`${t("lead.timeline")} (${lead.activities.length})`}>
            {lead.activities.length === 0 ? <Empty>—</Empty> : (
              <ol className="relative space-y-4 border-l border-border pl-5">
                {lead.activities.map((a) => (
                  <li key={a.id}>
                    <span className="absolute -left-1.5 mt-1.5 h-3 w-3 rounded-full border-2 border-card bg-brand" />
                    <div className="text-sm font-medium">{a.title}</div>
                    {a.body && <div className="mt-1 whitespace-pre-line rounded-lg bg-background p-2 text-sm">{a.body}</div>}
                    <div className="mt-1 text-xs text-muted">{a.user?.name ?? (a.type === "ai" ? "AI" : "PropPulse")} · {a.createdAt.toLocaleString("en-IN", { timeZone: org.timezone })}</div>
                  </li>
                ))}
              </ol>
            )}
          </Card>
          <Card icon={Phone} title={t("lead.calls")}>
            {lead.calls.length === 0 ? <p className="text-sm text-muted">{t("lead.noCalls")}</p> : (
              <div className="space-y-4">
                {lead.calls.map((c) => (
                  <details key={c.id} className="rounded-lg border border-border p-3">
                    <summary className="flex cursor-pointer flex-wrap items-center gap-x-2 text-sm">
                      <span className="inline-flex items-center gap-1.5 font-medium">{c.mode === "ai" ? <Bot className="h-4 w-4 text-brand" /> : <UserRound className="h-4 w-4" />}{c.mode === "ai" ? t("lead.aiAgent") : t("lead.humanAgent")}</span> · {c.direction.toLowerCase()} · {c.status}
                      {c.outcome && <> · <Badge tone={c.outcome === "visit_booked" || c.outcome === "qualified" ? "green" : "gray"}>{c.outcome}</Badge></>}
                      {c.sentiment && <> · {c.sentiment}</>} · {c.durationSec ? `${c.durationSec}s` : "—"} · {timeAgo(c.createdAt, loc)}
                    </summary>
                    {c.summary && <p className="mt-2 text-sm">{c.summary}</p>}
                    {c.objections.length > 0 && <p className="mt-1 text-xs text-muted">{t("lead.objections")}: {c.objections.join(", ")}</p>}
                    {c.recordingUrl && <audio controls src={c.recordingUrl} className="mt-2 w-full" preload="none" />}
                    <div className="mt-2 max-h-72 space-y-1 overflow-y-auto text-sm">
                      {(c.transcript as Turn[]).map((turn, i) => (
                        <p key={i}><b className={turn.role === "assistant" ? "text-brand" : ""}>{turn.role === "assistant" ? t("lead.aiAgent") : lead.name.split(" ")[0]}:</b> {turn.text}</p>
                      ))}
                    </div>
                  </details>
                ))}
              </div>
            )}
          </Card>
        </div>

        <div className="space-y-6">
          <LeadEditor lead={JSON.parse(JSON.stringify(lead))} agents={agents} currency={org.currency} />
          <Card icon={TrendingUp} title={t("lead.engagement")}>
            <div className="mb-3"><WinChance prob={lead.winProb} factors={lead.winFactors as { factor: string; effect: number }[] | null} /></div>
            <div className="grid grid-cols-2 gap-3 text-center">
              <div className="rounded-md bg-background p-3"><div className="text-xl font-semibold">{opens._sum.opens ?? 0}</div><div className="text-xs text-muted">{t("lead.linkOpens")}</div></div>
              <div className="rounded-md bg-background p-3"><div className="text-xl font-semibold">{lead.heatScore}</div><div className="text-xs text-muted">{t("lead.heat")}</div></div>
            </div>
            <p className="mt-3 text-xs text-muted">{t("lead.engagementHint")}</p>
          </Card>
          <Card icon={Home} title={t("lead.properties")} actions={<ShareProperty leadId={lead.id} properties={properties.map((p) => ({ id: p.id, title: p.title }))} />}>
            {lead.interests.length === 0 && suggestions.length === 0 && <p className="text-sm text-muted">{t("lead.addRequirements")}</p>}
            <ul className="space-y-2 text-sm">
              {lead.interests.map((i) => (
                <li key={i.propertyId} className="flex items-center justify-between gap-2">
                  <Link href={`/app/properties/${i.propertyId}`} className="truncate hover:text-brand">{i.property.title}</Link>
                  <Badge tone={i.status === "interested" ? "green" : i.status === "rejected" ? "red" : "blue"}>{i.status}</Badge>
                </li>
              ))}
            </ul>
            {suggestions.length > 0 && (
              <>
                <div className="eyebrow mb-2 mt-4">{t("lead.aiMatches")}</div>
                <ul className="space-y-2 text-sm">
                  {suggestions.map(({ p, s }) => (
                    <li key={p.id} className="flex items-center justify-between gap-2">
                      <Link href={`/app/properties/${p.id}`} className="truncate hover:text-brand">{p.title} · {money(p.price, org.currency)}</Link>
                      <Badge tone="purple">{s}% match</Badge>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </Card>
          <Card icon={Landmark} title={t("deals.title.section")} actions={!lead.anonymizedAt ? <NewDeal leadId={lead.id} properties={properties.map((p) => ({ id: p.id, title: p.title, price: p.price }))} /> : undefined}>
            <DealList deals={dealViews} currency={org.currency} canManage={isManager(user)} />
          </Card>
          <Card icon={FileText} title={t("docs.title")}>
            {lead.anonymizedAt ? <p className="text-sm text-muted">—</p> : <Documents leadId={lead.id} docs={docViews} />}
          </Card>
          <Card icon={CalendarCheck2} title={t("lead.visits")}>
            {lead.visits.length === 0 ? <p className="text-sm text-muted">{t("lead.noVisits")}</p> : (
              <ul className="space-y-2 text-sm">
                {lead.visits.map((v) => (
                  <li key={v.id}>
                    {v.scheduledAt.toLocaleString("en-IN", { timeZone: org.timezone, dateStyle: "medium", timeStyle: "short" })} · <Badge>{v.status}</Badge>
                    {v.property && <div className="text-xs text-muted">{v.property.title}</div>}
                    {v.rating && <div className="text-xs">Rating {v.rating}/5 {v.feedback && `— “${v.feedback}”`}</div>}
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card icon={ListTodo} title={t("lead.tasks")} actions={<NewTask leadId={lead.id} />}>
            {lead.tasks.length === 0 ? <p className="text-sm text-muted">{t("lead.noTasks")}</p> : (
              <ul className="space-y-2 text-sm">
                {lead.tasks.map((task) => (
                  <li key={task.id} className="flex gap-2"><TaskCheck id={task.id} done={task.done} title={task.title} /><span className={task.done ? "text-muted line-through" : ""}>{task.title}{task.dueAt && <span className="text-xs text-muted"> · {timeAgo(task.dueAt, loc)}</span>}</span></li>
                ))}
              </ul>
            )}
          </Card>
          <PrivacyActions leadId={lead.id} isAdmin={isAdmin(user)} isManager={isManager(user)} anonymizedAt={lead.anonymizedAt?.toISOString() ?? null} holdUntil={lead.legalHoldUntil?.toISOString() ?? null} />
          <Card icon={Gift} title={t("lead.referrals")}>
            <CopyField value={appUrl(`/r/${lead.referralCode}`)} label={t("lead.referralLink")} />
            {lead.referrals.length > 0 && (
              <ul className="mt-3 space-y-1 text-sm">
                {lead.referrals.map((r) => <li key={r.id}><Link className="text-brand" href={`/app/leads/${r.id}`}>{r.name}</Link> · <StageBadge stage={r.stage} /></li>)}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
