import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser, leadScope, isManager } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card, StageBadge, ScoreBadge, Badge, Empty } from "@/components/ui";
import { money, timeAgo } from "@/lib/format";
import { appUrl } from "@/lib/settings";
import { matchScore } from "@/lib/matching";
import { CopyField } from "@/components/client";
import { LeadActions, LeadEditor, NoteBox, ShareProperty } from "./lead-client";
import { NewTask } from "../../tasks/new-task";
import { TaskCheck } from "../../tasks/task-check";

type Turn = { role: string; text: string };

export default async function LeadPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ duplicate?: string }> }) {
  const user = await requireUser();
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
  const [agents, properties, opens] = await Promise.all([
    isManager(user) ? db.user.findMany({ where: { organizationId: org.id, active: true }, select: { id: true, name: true } }) : Promise.resolve([]),
    db.property.findMany({ where: { organizationId: org.id, status: "AVAILABLE" }, take: 300 }),
    db.trackingLink.aggregate({ where: { leadId: lead.id }, _sum: { opens: true } }),
  ]);
  const suggestions = properties
    .map((p) => ({ p, s: matchScore(lead, p) }))
    .filter((x) => x.s >= 50 && !lead.interests.some((i) => i.propertyId === x.p.id))
    .sort((a, b) => b.s - a.s)
    .slice(0, 4);

  return (
    <>
      {duplicate && <div className="mb-4 rounded-lg bg-amber-100 p-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">This person already existed — the new details were merged into their record.</div>}
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link href="/app/leads" className="text-xs text-muted hover:text-brand">← Leads</Link>
          <h1 className="mt-1 flex flex-wrap items-center gap-2 text-2xl font-semibold">
            {lead.name} <StageBadge stage={lead.stage} /> <ScoreBadge score={lead.score} />
            {lead.isSpam && <Badge tone="red">possible spam</Badge>}
            {lead.doNotContact && <Badge tone="red">do not contact</Badge>}
          </h1>
          <p className="mt-1 text-sm text-muted">
            {lead.phoneNormalized ?? lead.phone ?? "no phone"} · {lead.email ?? "no email"} · via {lead.source}
            {lead.partner && <> · partner <b>{lead.partner.name}</b></>}
            {lead.referredBy && <> · referred by <Link className="text-brand" href={`/app/leads/${lead.referredBy.id}`}>{lead.referredBy.name}</Link></>}
            {" · "}added {timeAgo(lead.createdAt)}
          </p>
          {lead.scoreReason && <p className="mt-1 text-xs text-muted">Score: {lead.scoreReason}</p>}
        </div>
        <LeadActions lead={{ id: lead.id, name: lead.name, phone: lead.phoneNormalized, email: lead.email }} />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <NoteBox leadId={lead.id} />
          <Card title={`Timeline (${lead.activities.length})`}>
            {lead.activities.length === 0 ? <Empty>No activity yet.</Empty> : (
              <ol className="relative space-y-4 border-l border-border pl-5">
                {lead.activities.map((a) => (
                  <li key={a.id}>
                    <span className="absolute -left-1.5 mt-1.5 h-3 w-3 rounded-full border-2 border-card bg-brand" />
                    <div className="text-sm font-medium">{a.title}</div>
                    {a.body && <div className="mt-1 whitespace-pre-line rounded-lg bg-background p-2 text-sm">{a.body}</div>}
                    <div className="mt-1 text-xs text-muted">{a.user?.name ?? (a.type === "ai" ? "AI" : "System")} · {a.createdAt.toLocaleString("en-IN", { timeZone: org.timezone })}</div>
                  </li>
                ))}
              </ol>
            )}
          </Card>
          <Card title="Calls">
            {lead.calls.length === 0 ? <p className="text-sm text-muted">No calls yet.</p> : (
              <div className="space-y-4">
                {lead.calls.map((c) => (
                  <details key={c.id} className="rounded-lg border border-border p-3">
                    <summary className="cursor-pointer text-sm">
                      <span className="font-medium">{c.mode === "ai" ? "🤖 AI call" : "👤 Agent call"}</span> · {c.direction.toLowerCase()} · {c.status}
                      {c.outcome && <> · <Badge tone={c.outcome === "visit_booked" || c.outcome === "qualified" ? "green" : "gray"}>{c.outcome}</Badge></>}
                      {c.sentiment && <> · {c.sentiment}</>} · {c.durationSec ? `${c.durationSec}s` : "—"} · {timeAgo(c.createdAt)}
                    </summary>
                    {c.summary && <p className="mt-2 text-sm">{c.summary}</p>}
                    {c.objections.length > 0 && <p className="mt-1 text-xs text-muted">Objections: {c.objections.join(", ")}</p>}
                    {c.recordingUrl && <audio controls src={c.recordingUrl} className="mt-2 w-full" preload="none" />}
                    <div className="mt-2 max-h-72 space-y-1 overflow-y-auto text-sm">
                      {(c.transcript as Turn[]).map((t, i) => (
                        <p key={i}><b className={t.role === "assistant" ? "text-brand" : ""}>{t.role === "assistant" ? "Agent" : lead.name.split(" ")[0]}:</b> {t.text}</p>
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
          <Card title="Engagement">
            <p className="text-sm">Link opens: <b>{opens._sum.opens ?? 0}</b> · Heat: <b>{lead.heatScore}</b></p>
            <p className="mt-1 text-xs text-muted">Every property link we send is personal. You get an alert when they keep opening them.</p>
          </Card>
          <Card title="Properties" actions={<ShareProperty leadId={lead.id} properties={properties.map((p) => ({ id: p.id, title: p.title }))} />}>
            {lead.interests.length === 0 && suggestions.length === 0 && <p className="text-sm text-muted">Add requirements to see matches.</p>}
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
                <div className="mb-1 mt-4 text-xs font-medium text-muted">AI-suggested matches</div>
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
          <Card title="Site visits">
            {lead.visits.length === 0 ? <p className="text-sm text-muted">None yet.</p> : (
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
          <Card title="Tasks" actions={<NewTask leadId={lead.id} />}>
            {lead.tasks.length === 0 ? <p className="text-sm text-muted">No tasks.</p> : (
              <ul className="space-y-2 text-sm">
                {lead.tasks.map((t) => (
                  <li key={t.id} className="flex gap-2"><TaskCheck id={t.id} done={t.done} /><span className={t.done ? "text-muted line-through" : ""}>{t.title}{t.dueAt && <span className="text-xs text-muted"> · {timeAgo(t.dueAt)}</span>}</span></li>
                ))}
              </ul>
            )}
          </Card>
          <Card title="Referrals">
            <CopyField value={appUrl(`/r/${lead.referralCode}`)} label="Personal referral link" />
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
