import { redirect } from "next/navigation";
import { requireUser, isManager } from "@/lib/auth";
import { db } from "@/lib/db";
import { Bars, Card, Empty, NUM, PageHeader, TABLE } from "@/components/ui";
import { label, sourceLabel } from "@/components/labels";
import { daysAgo, money } from "@/lib/format";
import { AskData } from "./ask";
import { getT } from "@/i18n/server";
import { aiConfigured } from "@/lib/ai";

export const metadata = { title: "Insights" };

export default async function InsightsPage() {
  const user = await requireUser();
  const { t } = await getT();
  if (!isManager(user)) redirect("/app");
  const org = user.organization;
  const since = daysAgo(90);
  const [agents, leads, visits, calls] = await Promise.all([
    db.user.findMany({ where: { organizationId: org.id, active: true }, select: { id: true, name: true, points: true } }),
    db.lead.findMany({ where: { organizationId: org.id, createdAt: { gte: since }, isSpam: false }, select: { id: true, source: true, stage: true, assignedToId: true, dealValue: true, lostReason: true } }),
    db.siteVisit.findMany({ where: { organizationId: org.id, createdAt: { gte: since } }, select: { agentId: true, status: true } }),
    db.call.findMany({ where: { organizationId: org.id, createdAt: { gte: since }, mode: "agent_bridge" }, select: { leadId: true } }),
  ]);
  const won = (s: string) => s === "CLOSED_WON" || s === "BOOKED";
  const board = agents
    .map((a) => {
      const mine = leads.filter((l) => l.assignedToId === a.id);
      const wins = mine.filter((l) => won(l.stage));
      const v = visits.filter((x) => x.agentId === a.id && x.status === "completed").length;
      const leadIds = new Set(mine.map((l) => l.id));
      const c = calls.filter((x) => x.leadId && leadIds.has(x.leadId)).length;
      return { ...a, leads: mine.length, wins: wins.length, revenue: wins.reduce((s, l) => s + (l.dealValue ?? 0), 0), visits: v, calls: c, conv: mine.length ? Math.round((wins.length / mine.length) * 100) : 0 };
    })
    .sort((x, y) => y.revenue - x.revenue || y.wins - x.wins || y.points - x.points);
  const sources = new Map<string, { leads: number; wins: number; revenue: number }>();
  for (const l of leads) {
    const k = l.source.split(":")[0] === "portal" ? l.source : l.source.split(":")[0];
    const s = sources.get(k) ?? { leads: 0, wins: 0, revenue: 0 };
    s.leads++;
    if (won(l.stage)) { s.wins++; s.revenue += l.dealValue ?? 0; }
    sources.set(k, s);
  }
  const lost = new Map<string, number>();
  for (const l of leads) {
    if (l.stage !== "CLOSED_LOST") continue;
    const reason = (l.lostReason || "not specified").split(" (")[0].toLowerCase(); // details are kept in brackets after the reason
    lost.set(reason, (lost.get(reason) ?? 0) + 1);
  }

  return (
    <>
      <PageHeader title={t("insights.title")} subtitle={t("insights.subtitle")} />
      <div className="space-y-4">
        <Card flush title={t("insights.leaderboard")}>
          <div className="overflow-x-auto" tabIndex={0} role="group" aria-label={t("insights.leaderboard")}>
            <table className={TABLE}>
              <thead><tr><th>{t("insights.colAgent")}</th><th className={NUM}>{t("insights.colLeads")}</th><th className={NUM}>{t("insights.colCalls")}</th><th className={NUM}>{t("insights.colVisits")}</th><th className={NUM}>{t("insights.colWins")}</th><th className={NUM}>{t("insights.colConv")}</th><th className={NUM}>{t("insights.colPoints")}</th><th className={NUM}>{t("insights.colRevenue")}</th></tr></thead>
              <tbody>
                {board.map((a) => (
                  <tr key={a.id}><td className="font-medium whitespace-nowrap">{a.name}</td><td className={NUM}>{a.leads}</td><td className={NUM}>{a.calls}</td><td className={NUM}>{a.visits}</td><td className={NUM}>{a.wins}</td><td className={NUM}>{a.conv}%</td><td className={NUM}>{a.points}</td><td className={NUM}>{money(a.revenue, org.currency)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="border-t border-border px-4 py-2.5 text-xs text-muted">{t("insights.pointsHint")}</p>
        </Card>
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <Card flush title={t("insights.sources")}>
            {sources.size === 0 ? <Empty>{t("insights.noLeads")}</Empty> : (
              <div className="overflow-x-auto" tabIndex={0} role="group" aria-label={t("insights.sources")}>
                <table className={TABLE}>
                  <thead><tr><th>{t("leads.colSource")}</th><th className={NUM}>{t("insights.colLeads")}</th><th className={NUM}>{t("insights.colWins")}</th><th className={NUM}>{t("insights.colConv")}</th><th className={NUM}>{t("insights.colRevenue")}</th></tr></thead>
                  <tbody>
                    {[...sources.entries()].sort((a, b) => b[1].revenue - a[1].revenue || b[1].leads - a[1].leads).map(([k, s]) => (
                      <tr key={k}><td>{sourceLabel(t, k)}</td><td className={NUM}>{s.leads}</td><td className={NUM}>{s.wins}</td><td className={NUM}>{s.leads ? Math.round((s.wins / s.leads) * 100) : 0}%</td><td className={NUM}>{money(s.revenue, org.currency)}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
          <Card title={t("insights.lost")}>
            {lost.size === 0 ? <p className="text-sm text-muted">{t("insights.noLost")}</p> : (
              <Bars rows={[...lost.entries()].sort((a, b) => b[1] - a[1]).map(([r, n]) => ({ key: r, label: label(t, "lost", r), value: n }))} />
            )}
          </Card>
        </div>
        <AskData ready={aiConfigured(org)} />
      </div>
    </>
  );
}
