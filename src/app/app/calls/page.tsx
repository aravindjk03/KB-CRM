import Link from "next/link";
import { requireUser, isAdmin, leadScope } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader, Badge, Empty, Figures, NUM, STICKY, TABLE } from "@/components/ui";
import { callLength, dateTime, label } from "@/components/labels";
import { getT } from "@/i18n/server";
import { LOCALE } from "@/i18n";

export const metadata = { title: "Calls" };

export default async function CallsPage() {
  const user = await requireUser();
  const { t, lang } = await getT();
  const loc = LOCALE[lang];
  const tz = user.organization.timezone;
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
  const topObj = [...objections.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);
  const result = (c: (typeof calls)[number]) => {
    const text = label(t, "callOutcome", c.outcome) || label(t, "callStatus", c.status);
    return <Badge tone={["visit_booked", "qualified", "transferred"].includes(c.outcome ?? "") ? "green" : ["failed", "error"].includes(c.outcome ?? c.status) ? "red" : "gray"}>{text}</Badge>;
  };
  const who = (c: (typeof calls)[number]) => `${c.mode === "ai" ? t("lead.aiAgent") : t("lead.humanAgent")}, ${label(t, "callDir", c.direction).toLowerCase()}`;
  return (
    <>
      <PageHeader title={t("calls.title")} subtitle={t("calls.subtitle")} />
      {calls.length === 0 ? (
        <div className="card"><Empty action={<Link href={isAdmin(user) ? "/app/settings?tab=integrations" : "/app/leads"} className="btn-secondary">{isAdmin(user) ? t("dash.openIntegrations") : t("common.openLeads")}</Link>}>{t("calls.empty")}</Empty></div>
      ) : (
        <>
          <Figures
            className="mb-4"
            items={[
              { label: t("calls.total"), value: calls.length },
              { label: t("calls.connected"), value: connected, hint: t("calls.connectRate", { n: Math.round((connected / calls.length) * 100) }) },
              { label: t("calls.booked"), value: booked },
              { label: t("calls.topObjection"), value: topObj[0] ? label(t, "lost", topObj[0][0]) : t("common.none"), hint: topObj.slice(1).map((o) => label(t, "lost", o[0])).join(", ") },
            ]}
          />
          <div className="card">
            <ul className="divide-y divide-border lg:hidden">
              {calls.map((c) => (
                <li key={c.id} className="px-4 py-3 text-sm">
                  <div className="flex items-start justify-between gap-3">
                    {c.lead ? <Link className="font-medium hover:underline" href={`/app/leads/${c.lead.id}`}>{c.lead.name}</Link> : <span className="text-muted">{t("common.unknown")}</span>}
                    {result(c)}
                  </div>
                  <div className="mt-0.5 text-xs text-muted">{who(c)}{c.durationSec ? ` · ${callLength(c.durationSec)}` : ""} · {dateTime(c.createdAt, loc, tz)}</div>
                  {c.summary && <p className="mt-1">{c.summary}</p>}
                </li>
              ))}
            </ul>
            <table className={`${TABLE} ${STICKY} hidden lg:table`}>
              <thead><tr><th className="rounded-tl-lg">{t("leads.colLead")}</th><th>{t("calls.colType")}</th><th>{t("calls.colOutcome")}</th><th className={NUM}>{t("calls.colLength")}</th><th>{t("calls.mood")}</th><th>{t("calls.colSummary")}</th><th className={`${NUM} rounded-tr-lg`}>{t("calls.colWhen")}</th></tr></thead>
              <tbody>
                {calls.map((c) => (
                  <tr key={c.id} className="align-top hover:bg-background">
                    <td>{c.lead ? <Link className="font-medium hover:underline" href={`/app/leads/${c.lead.id}`}>{c.lead.name}</Link> : <span className="text-muted">{t("common.unknown")}</span>}</td>
                    <td>{who(c)}</td>
                    <td>{result(c)}</td>
                    <td className={NUM}>{c.durationSec ? callLength(c.durationSec) : ""}</td>
                    <td className="text-muted">{label(t, "sentiment", c.sentiment)}</td>
                    <td className="max-w-lg">{c.summary}</td>
                    <td className={`${NUM} whitespace-nowrap text-muted`}>{dateTime(c.createdAt, loc, tz)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}
