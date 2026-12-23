import Link from "next/link";
import { requireUser, isManager } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader, Badge, Empty, Card, Stat } from "@/components/ui";
import { money } from "@/lib/format";
import { getT } from "@/i18n/server";
import type { Key } from "@/i18n";
import { OPEN_STAGES } from "@/lib/deals";
import { dealScope } from "@/lib/deals";
import { AlertTriangle, IndianRupee, Landmark, Wallet } from "lucide-react";
import { CommissionActions } from "./commission-actions";
import { CalendarFeed } from "./calendar-feed";

export const metadata = { title: "Deals" };

export default async function DealsPage() {
  const user = await requireUser();
  const { t } = await getT();
  const org = user.organization;
  const manager = isManager(user);
  const monthStart = new Date();
  monthStart.setUTCDate(1);
  monthStart.setUTCHours(0, 0, 0, 0);
  const [deals, overdue, commissions, closedThisMonth, me] = await Promise.all([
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
    db.user.findUniqueOrThrow({ where: { id: user.id }, select: { calendarToken: true } }),
  ]);
  const pipeline = deals.reduce((s, d) => s + d.value, 0);
  const due = overdue.reduce((s, p) => s + p.amount, 0);
  const owed = commissions.reduce((s, c) => s + c.amount, 0);
  const byStage = OPEN_STAGES.map((st) => ({ st, items: deals.filter((d) => d.stage === st) }));
  return (
    <>
      <PageHeader title={t("deals.pageTitle")} subtitle={t("deals.subtitle")} actions={<CalendarFeed hasFeed={Boolean(me.calendarToken)} />} />
      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Stat label={t("deals.statPipeline")} value={money(pipeline, org.currency)} hint={t("deals.statOpen", { n: deals.length })} icon={Landmark} />
        <Stat label={t("deals.statClosed")} value={money(closedThisMonth._sum.value ?? 0, org.currency)} hint={t("deals.statOpen", { n: closedThisMonth._count })} icon={IndianRupee} tone="green" />
        <Stat label={t("deals.statOverdue")} value={money(due, org.currency)} hint={t("deals.statOpen", { n: overdue.length })} icon={AlertTriangle} tone={overdue.length ? "red" : "blue"} />
        <Stat label={manager ? t("deals.statOwed") : t("deals.statMine")} value={money(owed, org.currency)} icon={Wallet} tone="violet" />
      </div>
      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {byStage.map(({ st, items }) => (
          <Card key={st} title={`${t(`deals.stage.${st}` as Key)} (${items.length})`}>
            {items.length === 0 ? <Empty>—</Empty> : (
              <ul className="space-y-3 text-sm">
                {items.map((d) => {
                  const paid = d.payments.filter((p) => p.paidAt).reduce((s, p) => s + p.amount, 0);
                  return (
                    <li key={d.id}>
                      <Link href={`/app/leads/${d.lead.id}`} className="font-medium hover:text-brand">{d.title}</Link>
                      <div className="text-xs text-muted">{d.lead.name} · {money(d.value, org.currency)}{d.owner && ` · ${d.owner.name}`}</div>
                      <div className="mt-1 h-1 overflow-hidden rounded bg-background"><div className="h-full bg-emerald-500" style={{ width: `${Math.min(100, d.value ? (paid / d.value) * 100 : 0)}%` }} /></div>
                      {d.expectedCloseDate && <div className="mt-0.5 text-[11px] text-muted">{t("deals.expectedClose")} {d.expectedCloseDate.toISOString().slice(0, 10)}</div>}
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title={t("deals.overdueTitle")}>
          {overdue.length === 0 ? <Empty>{t("deals.noOverdue")}</Empty> : (
            <ul className="divide-y divide-border text-sm">
              {overdue.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-2 py-2">
                  <div className="min-w-0">
                    <Link href={`/app/leads/${p.deal.lead.id}`} className="font-medium hover:text-brand">{p.deal.lead.name}</Link>
                    <div className="truncate text-xs text-muted">{p.deal.title} · {p.label}</div>
                  </div>
                  <div className="text-right"><div className="font-medium text-rose-700 dark:text-rose-300">{money(p.amount, org.currency)}</div><div className="text-xs text-muted">{p.dueDate?.toISOString().slice(0, 10)}</div></div>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title={t("deals.commissionsTitle")}>
          {commissions.length === 0 ? <Empty>{t("deals.noCommissions")}</Empty> : (
            <ul className="divide-y divide-border text-sm">
              {commissions.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-2 py-2">
                  <div className="min-w-0">
                    <div className="font-medium">{c.user?.name ?? c.partner?.name ?? "—"} {c.partner && <Badge tone="purple">{t("deals.partner")}</Badge>}</div>
                    <Link href={`/app/leads/${c.deal.leadId}`} className="truncate text-xs text-muted hover:text-brand">{c.deal.title} · {c.pct}%</Link>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-medium">{money(c.amount, org.currency)}</span>
                    <Badge tone={c.status === "approved" ? "green" : "amber"}>{t(`comm.status.${c.status}` as Key)}</Badge>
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
