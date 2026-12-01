import Link from "next/link";
import { requireUser, leadScope } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader, Badge, Empty, Stat } from "@/components/ui";
import { timeAgo } from "@/lib/format";
import { getT } from "@/i18n/server";
import { LOCALE } from "@/i18n";
import { Bot, CalendarCheck2, MessageSquareWarning, Phone, PhoneIncoming, UserRound } from "lucide-react";

export const metadata = { title: "Calls" };

export default async function CallsPage() {
  const user = await requireUser();
  const { t, lang } = await getT();
  const loc = LOCALE[lang];
  const calls = await db.call.findMany({
    where: { organizationId: user.organizationId, lead: leadScope(user) },
    orderBy: { createdAt: "desc" },
    take: 200,
    include: { lead: { select: { id: true, name: true } } },
  });
  const connected = calls.filter((c) => (c.durationSec ?? 0) > 10).length;
  const booked = calls.filter((c) => c.outcome === "visit_booked").length;
  const objections = new Map<string, number>();
  calls.forEach((c) => c.objections.forEach((o) => objections.set(o.toLowerCase(), (objections.get(o.toLowerCase()) ?? 0) + 1)));
  const topObj = [...objections.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
  return (
    <>
      <PageHeader title={t("calls.title")} subtitle={t("calls.subtitle")} />
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat icon={Phone} tone="blue" label={t("calls.total")} value={calls.length} />
        <Stat icon={PhoneIncoming} tone="green" label={t("calls.connected")} value={connected} hint={calls.length ? t("calls.connectRate", { n: Math.round((connected / calls.length) * 100) }) : undefined} />
        <Stat icon={CalendarCheck2} tone="amber" label={t("calls.booked")} value={booked} />
        <Stat icon={MessageSquareWarning} tone="red" label={t("calls.topObjection")} value={<span className="text-base">{topObj[0]?.[0] ?? "—"}</span>} hint={topObj.slice(1, 4).map((o) => o[0]).join(", ")} />
      </div>
      {calls.length === 0 ? <Empty>{t("calls.empty")}</Empty> : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="border-b border-border bg-background/60 text-left text-[11px] font-semibold tracking-wide text-muted uppercase"><tr><th className="p-3">{t("leads.colLead")}</th><th className="p-3">{t("calls.colType")}</th><th className="p-3">{t("common.status")}</th><th className="p-3">{t("calls.colOutcome")}</th><th className="p-3">{t("calls.colSummary")}</th><th className="p-3">{t("calls.colWhen")}</th></tr></thead>
            <tbody className="divide-y divide-border">
              {calls.map((c) => (
                <tr key={c.id} className="align-top">
                  <td className="p-3">{c.lead ? <Link className="font-medium hover:text-brand" href={`/app/leads/${c.lead.id}`}>{c.lead.name}</Link> : "—"}</td>
                  <td className="p-3"><span className="inline-flex items-center gap-1.5">{c.mode === "ai" ? <Bot className="h-4 w-4 text-brand" /> : <UserRound className="h-4 w-4" />}{c.mode === "ai" ? t("lead.aiAgent") : t("lead.humanAgent")}</span></td>
                  <td className="p-3">{c.status}{c.durationSec ? ` · ${c.durationSec}s` : ""}</td>
                  <td className="p-3">{c.outcome ? <Badge tone={["visit_booked", "qualified", "transferred"].includes(c.outcome) ? "green" : "gray"}>{c.outcome}</Badge> : "—"}{c.sentiment && <div className="mt-1 text-xs text-muted">{c.sentiment}</div>}</td>
                  <td className="max-w-md p-3 text-xs">{c.summary ?? "—"}</td>
                  <td className="p-3 text-xs text-muted">{timeAgo(c.createdAt, loc)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
