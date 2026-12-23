import { redirect } from "next/navigation";
import { requireUser, isManager } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card, PageHeader } from "@/components/ui";
import { daysAgo, money } from "@/lib/format";
import { AskData } from "./ask";
import { getT } from "@/i18n/server";
import { BarChart3, Trophy, TrendingDown } from "lucide-react";

export const metadata = { title: "AI insights" };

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
  leads.filter((l) => l.stage === "CLOSED_LOST").forEach((l) => lost.set((l.lostReason || "not specified").toLowerCase(), (lost.get((l.lostReason || "not specified").toLowerCase()) ?? 0) + 1));

  return (
    <>
      <PageHeader title={t("insights.title")} subtitle={t("insights.subtitle")} />
      <AskData />
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card icon={Trophy} title={t("insights.leaderboard")}>
          <div className="overflow-x-auto" tabIndex={0}>
            <table className="w-full text-sm">
              <thead className="text-left text-[11px] font-semibold tracking-wide text-muted uppercase"><tr><th className="py-2">{t("insights.colAgent")}</th><th>{t("insights.colLeads")}</th><th>{t("insights.colCalls")}</th><th>{t("insights.colVisits")}</th><th>{t("insights.colWins")}</th><th>{t("insights.colConv")}</th><th className="text-right">{t("insights.colRevenue")}</th></tr></thead>
              <tbody className="divide-y divide-border">
                {board.map((a, i) => (
                  <tr key={a.id}><td className="py-2 font-medium"><span className="mr-2 inline-block w-4 text-right text-xs tabular-nums text-muted">{i + 1}</span>{a.name}</td><td>{a.leads}</td><td>{a.calls}</td><td>{a.visits}</td><td>{a.wins}</td><td>{a.conv}%</td><td className="text-right">{money(a.revenue, org.currency)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-muted">Points (for gamified incentives): {board.map((a) => `${a.name.split(" ")[0]} ${a.points}`).join(" · ")}</p>
        </Card>
        <Card icon={BarChart3} title={t("insights.sources")}>
          <div className="overflow-x-auto" tabIndex={0}><table className="w-full text-sm">
            <thead className="text-left text-[11px] font-semibold tracking-wide text-muted uppercase"><tr><th className="py-2">{t("leads.colSource")}</th><th>{t("insights.colLeads")}</th><th>{t("insights.colWins")}</th><th>{t("insights.colConv")}</th><th className="text-right">{t("insights.colRevenue")}</th></tr></thead>
            <tbody className="divide-y divide-border">
              {[...sources.entries()].sort((a, b) => b[1].revenue - a[1].revenue || b[1].leads - a[1].leads).map(([k, s]) => (
                <tr key={k}><td className="py-2">{k}</td><td>{s.leads}</td><td>{s.wins}</td><td>{s.leads ? Math.round((s.wins / s.leads) * 100) : 0}%</td><td className="text-right">{money(s.revenue, org.currency)}</td></tr>
              ))}
            </tbody>
          </table></div>
        </Card>
        <Card icon={TrendingDown} title={t("insights.lost")}>
          {lost.size === 0 ? <p className="text-sm text-muted">{t("insights.noLost")}</p> : (
            <ul className="space-y-2 text-sm">{[...lost.entries()].sort((a, b) => b[1] - a[1]).map(([r, n]) => <li key={r} className="flex justify-between"><span>{r}</span><b>{n}</b></li>)}</ul>
          )}
        </Card>
      </div>
    </>
  );
}
