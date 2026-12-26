import Link from "next/link";
import { requireUser, isManager } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader, Badge, Empty, Card, Figures, NUM, TABLE } from "@/components/ui";
import { date } from "@/components/labels";
import { money } from "@/lib/format";
import { getT } from "@/i18n/server";
import { LOCALE, type Key } from "@/i18n";
import { OPEN_STAGES } from "@/lib/deals";
import { dealScope } from "@/lib/deals";
import { CommissionActions } from "./commission-actions";
import { DealStage } from "../leads/[id]/deals-client";

export const metadata = { title: "Deals" };

export default async function DealsPage() {
  const user = await requireUser();
  const { t, lang } = await getT();
  const loc = LOCALE[lang];
  const org = user.organization;
  const manager = isManager(user);
  const monthStart = new Date();
  monthStart.setUTCDate(1);
  monthStart.setUTCHours(0, 0, 0, 0);
  const [deals, overdue, commissions, closedThisMonth] = await Promise.all([
    db.deal.findMany({
      where: { ...dealScope(user), stage: { in: OPEN_STAGES } },
      include: { lead: { select: { id: true, name: true } }, owner: { select: { name: true } }, payments: { select: { amount: true, paidAt: true } } },
      orderBy: [{ expectedCloseDate: "asc" }, { updatedAt: "desc" }],
      take: 300,
    }),
    db.dealPayment.findMany({
      where: { paidAt: null, dueDate: { lt: new Date() }, deal: { ...dealScope(user), stage: { in: OPEN_STAGES } } },
      include: { deal: { select: { id: true, title: true, lead: { select: { id: true, name: true } } } } },
      orderBy: { dueDate: "asc" },
      take: 50,
    }),
    db.commission.findMany({
      where: { organizationId: org.id, status: { in: ["pending", "approved"] }, ...(manager ? {} : { userId: user.id }) },
      include: { deal: { select: { title: true, stage: true, leadId: true } }, user: { select: { name: true } }, partner: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
      take: 200,
    }),
    db.deal.aggregate({ where: { ...dealScope(user), stage: "closed", closedAt: { gte: monthStart } }, _sum: { value: true }, _count: true }),
  ]);
  const pipeline = deals.reduce((s, d) => s + d.value, 0);
  const due = overdue.reduce((s, p) => s + p.amount, 0);
  const owed = commissions.reduce((s, c) => s + c.amount, 0);
  const rows = [...deals].sort((a, b) => OPEN_STAGES.indexOf(b.stage as never) - OPEN_STAGES.indexOf(a.stage as never)).map((d) => {
    const paid = d.payments.filter((p) => p.paidAt).reduce((s, p) => s + p.amount, 0);
    return { ...d, paid, pct: d.value ? Math.min(100, Math.round((paid / d.value) * 100)) : 0 };
  });
  return (
    <>
      <PageHeader title={t("deals.pageTitle")} subtitle={t("deals.subtitle")} />
      <Figures
        className="mb-4"
        items={[
          { label: t("deals.statPipeline"), value: money(pipeline, org.currency), hint: t("deals.statOpen", { n: deals.length }) },
          { label: t("deals.statClosed"), value: money(closedThisMonth._sum.value ?? 0, org.currency), hint: t("deals.statOpen", { n: closedThisMonth._count }) },
          { label: t("deals.statOverdue"), value: money(due, org.currency), hint: t("deals.statPayments", { n: overdue.length }), tone: overdue.length ? "red" : undefined },
          { label: manager ? t("deals.statOwed") : t("deals.statMine"), value: money(owed, org.currency) },
        ]}
      />
      <Card flush title={t("deals.openTitle")} count={deals.length} className="mb-4">
        {deals.length === 0 ? <Empty action={<Link href="/app/leads?stage=NEGOTIATION" className="btn-secondary">{t("common.openLeads")}</Link>}>{t("deals.noneHere")}</Empty> : (
          <>
            <ul className="divide-y divide-border text-sm lg:hidden">
              {rows.map((d) => (
                <li key={d.id} className="px-4 py-3">
                  <div className="flex items-start justify-between gap-3"><Link href={`/app/leads/${d.lead.id}`} className="font-medium hover:underline">{d.title}</Link><span className="shrink-0 font-semibold tabular-nums">{money(d.value, org.currency)}</span></div>
                  <div className="mt-0.5 mb-2 text-xs text-muted">{d.lead.name} · {t("deals.pctReceived", { n: d.pct })}{d.expectedCloseDate && ` · ${t("deals.expectedClose")} ${date(d.expectedCloseDate, loc)}`}</div>
                  <DealStage id={d.id} stage={d.stage} title={d.title} canManage={manager} />
                </li>
              ))}
            </ul>
            <table className={`${TABLE} hidden lg:table`}>
              <thead><tr><th>{t("deals.title")}</th><th>{t("deals.customer")}</th><th>{t("deals.stage")}</th><th className={NUM}>{t("deals.value")}</th><th className={NUM}>{t("deals.colReceived")}</th><th className={NUM}>{t("deals.expectedClose")}</th><th>{t("leads.colAgent")}</th></tr></thead>
              <tbody>
                {rows.map((d) => (
                  <tr key={d.id} className="hover:bg-background">
                    <td><Link href={`/app/leads/${d.lead.id}`} className="font-medium hover:underline">{d.title}</Link></td>
                    <td>{d.lead.name}</td>
                    <td><DealStage id={d.id} stage={d.stage} title={d.title} canManage={manager} /></td>
                    <td className={NUM}>{money(d.value, org.currency)}</td>
                    <td className={NUM}>{money(d.paid, org.currency)} <span className="ml-1 inline-block w-9 text-muted">{d.pct}%</span></td>
                    <td className={NUM}>{d.expectedCloseDate ? date(d.expectedCloseDate, loc) : <span className="text-muted">{t("common.notSet")}</span>}</td>
                    <td>{d.owner?.name ?? <span className="text-muted">{t("common.unassigned")}</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </Card>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card flush title={t("deals.overdueTitle")} count={overdue.length}>
          {overdue.length === 0 ? <Empty>{t("deals.noOverdue")}</Empty> : (
            <ul className="divide-y divide-border text-sm">
              {overdue.map((p) => (
                <li key={p.id} className="flex items-start justify-between gap-3 px-4 py-2.5">
                  <div className="min-w-0">
                    <Link href={`/app/leads/${p.deal.lead.id}`} className="font-medium hover:underline">{p.deal.lead.name}</Link>
                    <div className="text-xs text-muted">{p.deal.title} · {p.label}</div>
                  </div>
                  <div className="shrink-0 text-right"><div className="font-semibold tabular-nums">{money(p.amount, org.currency)}</div><div className="text-xs font-medium text-rose-700 dark:text-rose-300">{p.dueDate && `${t("deals.due")} ${date(p.dueDate, loc)}`}</div></div>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card flush title={t("deals.commissionsTitle")} count={commissions.length}>
          {commissions.length === 0 ? <Empty>{t("deals.noCommissions")}</Empty> : (
            <ul className="divide-y divide-border text-sm">
              {commissions.map((c) => (
                <li key={c.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-2.5">
                  <div className="min-w-0">
                    <div className="font-medium">{c.user?.name ?? c.partner?.name ?? t("common.unknown")}{c.partner && <span className="font-normal text-muted"> · {t("deals.partner")}</span>}</div>
                    <Link href={`/app/leads/${c.deal.leadId}`} className="text-xs text-muted hover:underline">{c.deal.title}, {c.pct}%</Link>
                  </div>
                  <div className="flex items-center gap-3">
                    <Badge tone={c.status === "approved" ? "green" : "amber"}>{t(`comm.status.${c.status}` as Key)}</Badge>
                    <span className="font-semibold tabular-nums">{money(c.amount, org.currency)}</span>
                    {manager && <CommissionActions id={c.id} status={c.status} />}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
