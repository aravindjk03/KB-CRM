import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { requireUser, leadScope, isManager } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader, StageBadge, ScoreBadge, Empty, Badge } from "@/components/ui";
import { STAGES, money, timeAgo } from "@/lib/format";
import { getT } from "@/i18n/server";
import { LOCALE } from "@/i18n";
import type { Key } from "@/i18n";
import { Search, TrendingUp } from "lucide-react";
import { NewLead, ImportLeads } from "./lead-forms";
import { parseStage } from "@/lib/validators";

export const metadata = { title: "Leads" };

export default async function LeadsPage({ searchParams }: { searchParams: Promise<{ q?: string; stage?: string; sort?: string; source?: string; page?: string }> }) {
  const user = await requireUser();
  const { t, lang } = await getT();
  const loc = LOCALE[lang];
  const sp = await searchParams;
  const where: Prisma.LeadWhereInput = {
    ...leadScope(user),
    ...(sp.stage === "SPAM" ? { isSpam: true } : { isSpam: false }),
    ...(parseStage(sp.stage) ? { stage: parseStage(sp.stage) } : {}),
    ...(sp.source ? { source: { startsWith: sp.source } } : {}),
    ...(sp.q ? { AND: [{ OR: [{ name: { contains: sp.q, mode: "insensitive" } }, { phone: { contains: sp.q } }, { email: { contains: sp.q, mode: "insensitive" } }, { locations: { has: sp.q } }] }] } : {}),
  };
  const PAGE = 100;
  const page = Math.max(1, Math.min(1000, Number(sp.page) || 1));
  const [total, leads] = await Promise.all([db.lead.count({ where }), db.lead.findMany({
    where,
    orderBy: sp.sort === "score" ? [{ score: "desc" }, { id: "asc" }] : [{ createdAt: "desc" }, { id: "asc" }],
    take: PAGE,
    skip: (page - 1) * PAGE,
    include: { assignedTo: { select: { name: true } } },
  })]);
  const pages = Math.max(1, Math.ceil(total / PAGE));
  const qs = (o: Record<string, string | undefined>) => {
    const p = new URLSearchParams(Object.entries({ ...sp, page: undefined, ...o }).filter(([, v]) => v) as [string, string][]);
    return `?${p}`;
  };
  return (
    <>
      <PageHeader title={t("leads.title")} subtitle={t("leads.shown", { n: total })} actions={<>{isManager(user) && <ImportLeads />}<NewLead /></>} />
      <form className="mb-4 flex flex-wrap gap-2">
        <div className="relative w-full max-w-sm"><Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted" /><input name="q" defaultValue={sp.q} aria-label={t("leads.searchPh")} placeholder={t("leads.searchPh")} className="input pl-9" /></div>
        {sp.stage && <input type="hidden" name="stage" value={sp.stage} />}
        <select name="sort" aria-label={t("leads.sortBy")} defaultValue={sp.sort} className="input w-auto">
          <option value="">{t("leads.newest")}</option>
          <option value="score">{t("leads.highestScore")}</option>
        </select>
        <button className="btn-secondary">{t("common.filter")}</button>
      </form>
      <div className="mb-4 flex gap-1 overflow-x-auto border-b border-border">
        <Link href={qs({ stage: undefined })} className={`shrink-0 border-b-2 px-3 py-2 text-sm ${!sp.stage ? "border-brand font-medium text-brand" : "border-transparent text-muted hover:text-foreground"}`}>{t("common.all")}</Link>
        {[...STAGES, "SPAM"].map((s) => (
          <Link key={s} href={qs({ stage: s })} className={`shrink-0 border-b-2 px-3 py-2 text-sm ${sp.stage === s ? "border-brand font-medium text-brand" : "border-transparent text-muted hover:text-foreground"}`}>{t(`stage.${s}` as Key)}</Link>
        ))}
      </div>
      {leads.length === 0 ? (
        <Empty>{t("leads.empty")}</Empty>
      ) : (
        <div className="card overflow-x-auto">
          {/* phones: one tappable card per lead instead of a sideways-scrolling table */}
          <ul className="divide-y divide-border md:hidden">
            {leads.map((l) => (
              <li key={l.id}>
                <Link href={`/app/leads/${l.id}`} className="block px-4 py-3.5 active:bg-brand-soft">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="truncate font-medium">{l.name}</div>
                      <div className="truncate text-xs text-muted">{l.phoneNormalized ?? l.phone ?? l.email}</div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1"><ScoreBadge score={l.score} />{l.heatScore >= 3 && <TrendingUp className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-300" />}</div>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                    <StageBadge stage={l.stage} />
                    <span>{[l.intent ? t(`intent.${l.intent}` as Key) : null, l.bedrooms ? `${l.bedrooms}BHK` : null, l.locations[0], l.budgetMax ? `≤ ${money(l.budgetMax, user.organization.currency)}` : null].filter(Boolean).join(" · ")}</span>
                  </div>
                  <div className="mt-1 text-xs text-muted">{l.assignedTo?.name ?? t("common.unassigned")} · {t("leads.colLastContact")}: {l.lastContactedAt ? timeAgo(l.lastContactedAt, loc) : t("common.never")}</div>
                </Link>
              </li>
            ))}
          </ul>
          <table className="hidden w-full min-w-[800px] text-sm md:table">
            <thead className="border-b border-border bg-background/60 text-left text-[11px] font-semibold tracking-wide text-muted uppercase">
              <tr>
                <th className="px-4 py-3">{t("leads.colLead")}</th><th className="px-4 py-3">{t("leads.colStage")}</th><th className="px-4 py-3">{t("leads.colScore")}</th><th className="px-4 py-3">{t("leads.colLooking")}</th><th className="px-4 py-3">{t("leads.colSource")}</th><th className="px-4 py-3">{t("leads.colAgent")}</th><th className="px-4 py-3">{t("leads.colLastContact")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {leads.map((l) => (
                <tr key={l.id} className="transition hover:bg-background/70">
                  <td className="px-4 py-3">
                    <Link href={`/app/leads/${l.id}`} className="font-medium hover:text-brand">{l.name}</Link>
                    <div className="text-xs text-muted">{l.phoneNormalized ?? l.phone ?? l.email}</div>
                  </td>
                  <td className="px-4 py-3"><StageBadge stage={l.stage} /></td>
                  <td className="px-4 py-3"><ScoreBadge score={l.score} />{l.winProb != null && <span className="ml-2 text-xs text-muted" title={t("ml.win")}>{Math.round(l.winProb * 100)}%</span>}{l.heatScore >= 3 && <TrendingUp className="ml-1 inline h-3.5 w-3.5 text-emerald-700 dark:text-emerald-300" />}</td>
                  <td className="px-4 py-3 text-xs">
                    {[l.intent ? t(`intent.${l.intent}` as Key) : null, l.bedrooms ? `${l.bedrooms}BHK` : null, l.locations.slice(0, 2).join(", ")].filter(Boolean).join(" · ")}
                    {l.budgetMax ? <div className="text-muted">≤ {money(l.budgetMax, user.organization.currency)}</div> : null}
                  </td>
                  <td className="px-4 py-3"><Badge>{l.source}</Badge></td>
                  <td className="px-4 py-3 text-xs">{l.assignedTo?.name ?? <span className="text-muted">{t("common.unassigned")}</span>}</td>
                  <td className="px-4 py-3 text-xs text-muted">{l.lastContactedAt ? timeAgo(l.lastContactedAt, loc) : t("common.never")}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {pages > 1 && (
            <div className="flex items-center justify-between border-t border-border px-4 py-3 text-sm">
              <span className="text-muted">{`${page} / ${pages}`}</span>
              <span className="flex gap-2">
                {page > 1 && <Link className="btn-secondary px-3 py-1" href={qs({ page: String(page - 1) })}>←</Link>}
                {page < pages && <Link className="btn-secondary px-3 py-1" href={qs({ page: String(page + 1) })}>→</Link>}
              </span>
            </div>
          )}
        </div>
      )}
    </>
  );
}
