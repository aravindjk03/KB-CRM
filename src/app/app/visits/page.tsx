import Link from "next/link";
import { requireUser, isManager } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader, Badge, Empty, Card, Rating } from "@/components/ui";
import { VisitActions } from "./visit-actions";
import { getT } from "@/i18n/server";


export const metadata = { title: "Site visits" };

export default async function VisitsPage() {
  const user = await requireUser();
  const { t } = await getT();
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
      <PageHeader title={t("visits.title")} subtitle={t("visits.subtitle")} />
      <Card title={`${t("visits.upcoming")} (${upcoming.length})`}>
        {upcoming.length === 0 ? <Empty>{t("visits.none")}</Empty> : (
          <ul className="divide-y divide-border">
            {upcoming.map((v) => (
              <li key={v.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="text-sm">
                  <div className="font-medium">{fmt(v.scheduledAt)} · <Link href={`/app/leads/${v.leadId}`} className="hover:text-brand">{v.lead.name}</Link></div>
                  <div className="text-xs text-muted">{v.property ? `${v.property.title}, ${v.property.locality}` : t("visits.general")} · {v.agent?.name ?? t("common.unassigned")} {v.status === "checked_in" && <Badge tone="green">{t("visits.checkedIn")}</Badge>} {v.noShowRisk != null && v.noShowRisk >= 0.35 && <Badge tone={v.noShowRisk >= 0.5 ? "red" : "amber"}>{t("ml.noshow")} {Math.round(v.noShowRisk * 100)}%</Badge>}</div>
                </div>
                <VisitActions id={v.id} status={v.status} />
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card title={t("visits.past")} className="mt-6">
        {past.length === 0 ? <p className="text-sm text-muted">{t("lead.noVisits")}</p> : (
          <ul className="divide-y divide-border text-sm">
            {past.map((v) => (
              <li key={v.id} className="py-2">
                {fmt(v.scheduledAt)} · <Link className="hover:text-brand" href={`/app/leads/${v.leadId}`}>{v.lead.name}</Link> · <Badge tone={v.status === "completed" ? "green" : v.status === "no_show" ? "red" : "gray"}>{v.status}</Badge>
                {v.rating && <> · <Rating value={v.rating} /></>}{v.feedback && <span className="text-muted"> — “{v.feedback}”</span>}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
