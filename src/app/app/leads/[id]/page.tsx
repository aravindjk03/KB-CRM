import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser, leadScope, isManager } from "@/lib/auth";
import { db } from "@/lib/db";
import { BackLink, Badge, Card, Empty, LINK, ScoreBadge, StageBadge, Rating } from "@/components/ui";
import { activityTitle, callLength, date, dateTime, label, sourceLabel } from "@/components/labels";
import { money, timeAgo } from "@/lib/format";
import { appUrl } from "@/lib/settings";
import { matchScore } from "@/lib/matching";
import { CopyField } from "@/components/client";
import { getT } from "@/i18n/server";
import { LOCALE } from "@/i18n";
import type { Key } from "@/i18n";
import { aiConfigured } from "@/lib/ai";
import { DealList, Documents, NewDeal, type DealView } from "./deals-client";
import { StageSelect } from "../stage-change";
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
    commissions: d.commissions.filter((c) => isManager(user) || c.userId === user.id).map((c) => ({ id: c.id, pct: c.pct, amount: c.amount, status: c.status, who: c.user?.name ?? c.partner?.name ?? t("common.unknown") })),
  }));
  const docViews = docs.map((d) => ({ id: d.id, filename: d.filename, kind: d.kind, size: d.size, createdAt: d.createdAt.toISOString(), uploadedBy: d.uploadedBy?.name ?? null, canDelete: isManager(user) || d.uploadedById === user.id }));
  const suggestions = properties
    .map((p) => ({ p, s: matchScore(lead, p) }))
    .filter((x) => x.s >= 50 && !lead.interests.some((i) => i.propertyId === x.p.id))
    .sort((a, b) => b.s - a.s)
    .slice(0, 4);

  const now = new Date();
  const blocked = lead.doNotContact || lead.isSpam;
  const looking = [lead.intent ? t(`intent.${lead.intent}` as Key) : null, lead.bedrooms ? t("leads.bhk", { n: lead.bedrooms }) : null, lead.locations.join(", ")].filter(Boolean).join(" · ");
  const overdue = lead.nextFollowUpAt && lead.nextFollowUpAt < now;
  const facts: { label: string; value: React.ReactNode }[] = [
    { label: t("leads.colLooking"), value: looking || <span className="text-muted">{t("common.notSet")}</span> },
    { label: t("leads.fBudgetMax"), value: lead.budgetMax ? money(lead.budgetMax, org.currency) : <span className="text-muted">{t("common.notSet")}</span> },
    { label: t("leads.fFollowUp"), value: lead.nextFollowUpAt ? <span className={overdue ? "text-rose-700 dark:text-rose-300" : ""}>{dateTime(lead.nextFollowUpAt, loc, org.timezone)}</span> : <span className="text-muted">{t("common.notSet")}</span> },
    { label: t("leads.colLastContact"), value: lead.lastContactedAt ? timeAgo(lead.lastContactedAt, loc) : <span className="text-muted">{t("dash.notContacted")}</span> },
    { label: t("leads.colAgent"), value: lead.assignedTo?.name ?? <span className="text-muted">{t("common.unassigned")}</span> },
  ];

  return (
    <>
      {duplicate && <div role="status" className="mb-4 rounded-md border border-border-strong bg-card p-3 text-sm">{t("lead.duplicate")}</div>}
      <BackLink href="/app/leads" label={t("nav.leads")} />
      <section className="card mb-4">
        <div className="flex flex-col gap-4 p-4 xl:flex-row xl:items-start xl:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h1 className="text-2xl font-semibold tracking-tight">{lead.name}</h1>
              {lead.isSpam && <Badge tone="red">{t("lead.possibleSpam")}</Badge>}
              {lead.doNotContact && <Badge tone="red">{t("leads.dnc")}</Badge>}
            </div>
            <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
              {lead.phoneNormalized || lead.phone ? (blocked || !lead.consentCall ? <span>{lead.phoneNormalized ?? lead.phone}</span> : <a href={`tel:${lead.phoneNormalized ?? lead.phone}`} className={LINK}>{lead.phoneNormalized ?? lead.phone}</a>) : <span>{t("lead.noPhone")}</span>}
              {lead.email && (blocked ? <span>{lead.email}</span> : <a href={`mailto:${lead.email}`} className={`${LINK} wrap-anywhere`}>{lead.email}</a>)}
              <span>{t("leads.colSource")}: {sourceLabel(t, lead.source)}{lead.partner && ` (${lead.partner.name})`}</span>
              {lead.referredBy && <span>{t("lead.referredBy")} <Link className={LINK} href={`/app/leads/${lead.referredBy.id}`}>{lead.referredBy.name}</Link></span>}
              <span>{t("lead.added", { t: timeAgo(lead.createdAt, loc) })}</span>
            </p>
          </div>
          <LeadActions lead={{ id: lead.id, name: lead.name, phone: lead.phoneNormalized, canCall: !blocked && lead.consentCall, canWhatsapp: !blocked && lead.consentWhatsapp, canExport: isManager(user) && !lead.anonymizedAt }} />
        </div>
        {lead.doNotContact && <p className="border-t border-border px-4 py-2.5 text-sm text-rose-700 dark:text-rose-300">{t("lead.dncNotice")}</p>}
        <dl className="grid grid-cols-2 gap-x-4 gap-y-4 border-t border-border p-4 text-sm sm:grid-cols-4 xl:grid-cols-7">
          <div><dt className="mb-1 text-xs text-muted">{t("leads.colStage")}</dt><dd className="max-w-48"><StageSelect lead={{ id: lead.id, dealValue: lead.dealValue, budgetMax: lead.budgetMax }} stage={lead.stage} currency={org.currency} /></dd></div>
          <div>
            <dt className="mb-1 text-xs text-muted">{t("leads.colScore")}</dt>
            <dd>
              <ScoreBadge score={lead.score} />
              {lead.scoreReason && (
                <details className="mt-0.5 text-xs text-muted">
                  <summary className="cursor-pointer select-none hover:text-foreground">{t("lead.scoreWhyShort")}</summary>
                  <p className="mt-1">{lead.scoreReason}</p>
                </details>
              )}
            </dd>
          </div>
          {facts.map((f) => <div key={f.label}><dt className="mb-1 text-xs text-muted">{f.label}</dt><dd className="font-medium wrap-anywhere">{f.value}</dd></div>)}
        </dl>
      </section>

      <div className="grid items-start gap-4 lg:grid-cols-3 lg:grid-rows-[auto_1fr]">
        <div className="min-w-0 space-y-4 lg:col-span-2">
          {isManager(user) && <Duplicates items={dupItems} />}
          <NoteBox leadId={lead.id} stage={lead.stage} aiReady={aiConfigured(org)} />
          <Messages key={inbound[0]?.id} items={inbound.map((m) => ({ id: m.id, body: m.body, at: dateTime(m.createdAt, loc, org.timezone), channel: label(t, "channel", m.channel), intent: m.intentLabel ?? m.intent, score: m.intentScore, labelled: Boolean(m.intentLabel) }))} />
          <Card flush title={t("lead.timeline")} count={lead.activities.length}>
            {lead.activities.length === 0 ? <Empty>{t("dash.noActivity")}</Empty> : (
              <ol className="max-h-[36rem] divide-y divide-border overflow-y-auto" tabIndex={0} aria-label={t("lead.timeline")}>
                {lead.activities.map((a) => (
                  <li key={a.id} className="grid gap-x-4 px-4 py-2.5 text-sm sm:grid-cols-[1fr_auto]">
                    <div className="min-w-0">
                      <div className="font-medium">{activityTitle(t, a.title)}</div>
                      {a.body && <div className="mt-0.5 whitespace-pre-line text-muted wrap-anywhere">{a.body}</div>}
                    </div>
                    <div className="text-xs text-muted sm:pt-0.5 sm:text-right">{dateTime(a.createdAt, loc, org.timezone)}<span className="sm:block"><span className="sm:hidden"> · </span>{a.user?.name ?? (a.type === "ai" ? t("lead.aiAgent") : t("lead.automatic"))}</span></div>
                  </li>
                ))}
              </ol>
            )}
          </Card>
          <Card flush title={t("lead.calls")} count={lead.calls.length}>
            {lead.calls.length === 0 ? <Empty>{t("lead.noCalls")}</Empty> : (
              <ul className="divide-y divide-border">
                {lead.calls.map((c) => (
                  <li key={c.id}>
                    <details className="group">
                      <summary className="flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 text-sm hover:bg-background">
                        <span className="font-medium">{c.mode === "ai" ? t("lead.aiAgent") : t("lead.humanAgent")}</span>
                        <span className="text-muted">{label(t, "callDir", c.direction)}</span>
                        <Badge tone={c.outcome === "visit_booked" || c.outcome === "qualified" ? "green" : "gray"}>{label(t, "callOutcome", c.outcome) || label(t, "callStatus", c.status)}</Badge>
                        <span className="ml-auto text-xs text-muted tabular-nums">{c.durationSec ? `${callLength(c.durationSec)} · ` : ""}{dateTime(c.createdAt, loc, org.timezone)}</span>
                      </summary>
                      <div className="space-y-2 px-4 pb-4 text-sm">
                        {c.summary && <p>{c.summary}</p>}
                        <p className="text-xs text-muted">{[c.sentiment && `${t("calls.mood")}: ${label(t, "sentiment", c.sentiment)}`, c.objections.length > 0 && `${t("lead.objections")}: ${c.objections.join(", ")}`].filter(Boolean).join(" · ")}</p>
                        {c.recordingUrl && <audio controls src={c.recordingUrl} className="w-full" preload="none" />}
                        {(c.transcript as Turn[]).length > 0 && (
                          <div className="max-h-72 space-y-1 overflow-y-auto rounded-md bg-background p-3" tabIndex={0} role="group" aria-label={t("calls.transcript")}>
                            {(c.transcript as Turn[]).map((turn, i) => <p key={i}><b>{turn.role === "assistant" ? t("lead.aiAgent") : lead.name.split(" ")[0]}:</b> {turn.text}</p>)}
                          </div>
                        )}
                      </div>
                    </details>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div className="min-w-0 space-y-4 lg:col-start-3 lg:row-span-2 lg:row-start-1">
          <Card flush title={t("lead.tasks")} actions={<NewTask leadId={lead.id} />}>
            {lead.tasks.length === 0 ? <p className="p-4 text-sm text-muted">{t("lead.noTasks")}</p> : (
              <ul className="divide-y divide-border text-sm">
                {lead.tasks.map((task) => (
                  <li key={task.id} className="flex gap-3 px-4 py-2.5">
                    <TaskCheck id={task.id} done={task.done} title={task.title} />
                    <span className={task.done ? "text-muted line-through" : ""}>{task.title}{task.dueAt && <span className={`block text-xs ${!task.done && task.dueAt < now ? "font-medium text-rose-700 dark:text-rose-300" : "text-muted"}`}>{dateTime(task.dueAt, loc, org.timezone)}</span>}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card flush title={t("lead.visits")}>
            {lead.visits.length === 0 ? <p className="p-4 text-sm text-muted">{t("lead.noVisitsYet")}</p> : (
              <ul className="divide-y divide-border text-sm">
                {lead.visits.map((v) => (
                  <li key={v.id} className="px-4 py-2.5">
                    <div className="flex items-center justify-between gap-2"><span className="font-medium">{dateTime(v.scheduledAt, loc, org.timezone)}</span><Badge tone={v.status === "completed" ? "green" : v.status === "no_show" ? "red" : "gray"}>{label(t, "visitStatus", v.status)}</Badge></div>
                    <div className="text-xs text-muted">{v.property?.title ?? t("visits.general")}</div>
                    {v.rating && <div className="mt-1 text-xs"><Rating value={v.rating} /> {v.feedback}</div>}
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card title={t("deals.title.section")} actions={!lead.anonymizedAt ? <NewDeal leadId={lead.id} properties={properties.map((p) => ({ id: p.id, title: p.title, price: p.price }))} /> : undefined}>
            <DealList deals={dealViews} currency={org.currency} canManage={isManager(user)} />
          </Card>
          <Card title={t("lead.properties")} actions={!blocked && <ShareProperty leadId={lead.id} properties={properties.map((p) => ({ id: p.id, title: p.title }))} />}>
            {lead.interests.length === 0 && suggestions.length === 0 && <p className="text-sm text-muted">{t("lead.addRequirements")}</p>}
            <ul className="space-y-2 text-sm">
              {lead.interests.map((i) => (
                <li key={i.propertyId} className="flex items-center justify-between gap-2">
                  <Link href={`/app/properties/${i.propertyId}`} className="truncate font-medium hover:underline">{i.property.title}</Link>
                  <Badge tone={i.status === "interested" ? "green" : i.status === "rejected" ? "red" : "gray"}>{label(t, "interest", i.status)}</Badge>
                </li>
              ))}
            </ul>
            {suggestions.length > 0 && (
              <>
                <h3 className="mt-4 mb-2 text-xs font-medium text-muted">{t("lead.aiMatches")}</h3>
                <ul className="space-y-2 text-sm">
                  {suggestions.map(({ p, s }) => (
                    <li key={p.id} className="flex items-start justify-between gap-3">
                      <span className="min-w-0"><Link href={`/app/properties/${p.id}`} className="block truncate font-medium hover:underline">{p.title}</Link><span className="text-xs text-muted">{money(p.price, org.currency)}</span></span>
                      <span className="shrink-0 text-xs text-muted tabular-nums">{t("lead.match", { n: s })}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </Card>
          <Card title={t("lead.engagement")}>
            <div className="space-y-2 text-sm">
              <WinChance prob={lead.winProb} factors={lead.winFactors as { factor: string; effect: number }[] | null} />
              <div className="flex justify-between"><span className="text-muted">{t("lead.linkOpens")}</span><span className="font-semibold tabular-nums">{opens._sum.opens ?? 0}</span></div>
              <div className="flex justify-between"><span className="text-muted">{t("lead.heat")}</span><span className="font-semibold tabular-nums">{lead.heatScore}</span></div>
            </div>
            <p className="mt-3 text-xs text-muted">{t("lead.engagementHint")}</p>
          </Card>
          {!lead.anonymizedAt && <Card title={t("docs.title")}><Documents leadId={lead.id} docs={docViews} /></Card>}
          <Card title={t("lead.referrals")}>
            <CopyField value={appUrl(`/r/${lead.referralCode}`)} label={t("lead.referralLink")} />
            {lead.referrals.length > 0 && (
              <ul className="mt-3 space-y-2 text-sm">
                {lead.referrals.map((r) => <li key={r.id} className="flex items-center justify-between gap-2"><Link className="truncate font-medium hover:underline" href={`/app/leads/${r.id}`}>{r.name}</Link><StageBadge stage={r.stage} /></li>)}
              </ul>
            )}
          </Card>
          <PrivacyActions leadId={lead.id} isAdmin={isAdmin(user)} isManager={isManager(user)} anonymizedAt={lead.anonymizedAt ? date(lead.anonymizedAt, loc, org.timezone) : null} holdUntil={lead.legalHoldUntil ? date(lead.legalHoldUntil, loc, org.timezone) : null} />
        </div>
        <div className="min-w-0 lg:col-span-2"><LeadEditor lead={JSON.parse(JSON.stringify(lead))} agents={agents} /></div>
      </div>
    </>
  );
}
