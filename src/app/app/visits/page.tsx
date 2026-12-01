import Link from "next/link";
import { requireUser, isManager } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader, Badge, Empty, Card } from "@/components/ui";
import { VisitActions } from "./visit-actions";

export const metadata = { title: "Site visits" };

export default async function VisitsPage() {
  const user = await requireUser();
  const org = user.organization;
  const visits = await db.siteVisit.findMany({
    where: { organizationId: org.id, ...(isManager(user) ? {} : { agentId: user.id }) },
    orderBy: { scheduledAt: "asc" },
    include: { lead: true, property: true, agent: { select: { name: true } } },
    take: 300,
  });
  const now = new Date();
  const upcoming = visits.filter((v) => (v.scheduledAt >= new Date(now.getTime() - 6 * 3600_000) && v.status === "scheduled") || v.status === "checked_in");
  const past = visits.filter((v) => !upcoming.includes(v)).reverse().slice(0, 50);
  const fmt = (d: Date) => d.toLocaleString("en-IN", { timeZone: org.timezone, weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
  return (
    <>
      <PageHeader title="Site visits" subtitle="Check in on arrival (GPS-verified). Leads get reminders before and a feedback request after." />
      <Card title={`Upcoming (${upcoming.length})`}>
        {upcoming.length === 0 ? <Empty>No upcoming visits.</Empty> : (
          <ul className="divide-y divide-border">
            {upcoming.map((v) => (
              <li key={v.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="text-sm">
                  <div className="font-medium">{fmt(v.scheduledAt)} · <Link href={`/app/leads/${v.leadId}`} className="hover:text-brand">{v.lead.name}</Link></div>
                  <div className="text-xs text-muted">{v.property ? `${v.property.title}, ${v.property.locality}` : "General consultation"} · {v.agent?.name ?? "unassigned"} {v.status === "checked_in" && <Badge tone="green">checked in</Badge>}</div>
                </div>
                <VisitActions id={v.id} status={v.status} />
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card title="Past visits" className="mt-6">
        {past.length === 0 ? <p className="text-sm text-muted">None yet.</p> : (
          <ul className="divide-y divide-border text-sm">
            {past.map((v) => (
              <li key={v.id} className="py-2">
                {fmt(v.scheduledAt)} · <Link className="hover:text-brand" href={`/app/leads/${v.leadId}`}>{v.lead.name}</Link> · <Badge tone={v.status === "completed" ? "green" : v.status === "no_show" ? "red" : "gray"}>{v.status}</Badge>
                {v.rating && <> · {"★".repeat(v.rating)}</>}{v.feedback && <span className="text-muted"> — “{v.feedback}”</span>}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
