import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { requireUser, leadScope, isManager } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader, StageBadge, ScoreBadge, Empty, NUM, STICKY, TABLE } from "@/components/ui";
import { TabStrip } from "@/components/client";
import { dateTime, sourceLabel, today } from "@/components/labels";
import { STAGES, money, timeAgo } from "@/lib/format";
import { getT } from "@/i18n/server";
import { LOCALE } from "@/i18n";
import type { Key } from "@/i18n";
import { NewLead } from "./lead-forms";
import { ImportLeads } from "./import-leads";
import { parseStage } from "@/lib/validators";

export const metadata = { title: "Leads" };

const VIEWS = ["new", "followup", "mine"] as const;

export default async function LeadsPage({ searchParams }: { searchParams: Promise<{ q?: string; stage?: string; sort?: string; source?: string; view?: string; page?: string }> }) {
  const user = await requireUser();
  const { t, lang } = await getT();
  const loc = LOCALE[lang];
  const org = user.organization;
  const sp = await searchParams;
  const day = today(org.timezone);
  const views: Record<string, Prisma.LeadWhereInput> = {
    new: { stage: "NEW", lastContactedAt: null },
    followup: { nextFollowUpAt: { lt: day.end }, stage: { notIn: ["CLOSED_WON", "CLOSED_LOST"] } },
    mine: { assignedToId: user.id },
  };
  const where: Prisma.LeadWhereInput = {
    ...leadScope(user),
    ...(sp.stage === "SPAM" ? { isSpam: true } : { isSpam: false }),
    ...(parseStage(sp.stage) ? { stage: parseStage(sp.stage) } : {}),
    ...(sp.source ? { source: { startsWith: sp.source } } : {}),
    AND: [
      ...(sp.q ? [{ OR: [{ name: { contains: sp.q, mode: "insensitive" as const } }, { phone: { contains: sp.q } }, { email: { contains: sp.q, mode: "insensitive" as const } }, { locations: { has: sp.q } }] }] : []),
      ...(sp.view && views[sp.view] ? [views[sp.view]] : []),
    ],
  };
  const PAGE = 100;
  const page = Math.max(1, Math.min(1000, Number(sp.page) || 1));
  const [total, leads, sources] = await Promise.all([
    db.lead.count({ where }),
    db.lead.findMany({
      where,
      orderBy: sp.sort === "score" ? [{ score: "desc" }, { id: "asc" }] : sp.view === "followup" ? [{ nextFollowUpAt: "asc" }, { id: "asc" }] : [{ createdAt: "desc" }, { id: "asc" }],
      take: PAGE,
      skip: (page - 1) * PAGE,
      include: { assignedTo: { select: { name: true } } },
    }),
    db.lead.groupBy({ by: ["source"], where: leadScope(user), orderBy: { _count: { source: "desc" } }, take: 50 }),
  ]);
  const pages = Math.max(1, Math.ceil(total / PAGE));
  const qs = (o: Record<string, string | undefined>) => {
    const p = new URLSearchParams(Object.entries({ ...sp, page: undefined, ...o }).filter(([, v]) => v) as [string, string][]);
    return `?${p}`;
  };
  const filtered = Boolean(sp.q || sp.stage || sp.source || sp.view);
  const looking = (l: (typeof leads)[number]) => [l.intent ? t(`intent.${l.intent}` as Key) : null, l.bedrooms ? t("leads.bhk", { n: l.bedrooms }) : null, l.locations.slice(0, 2).join(", ")].filter(Boolean).join(" · ");
  const followUp = (d: Date) => <span className={d < day.now ? "font-medium text-rose-700 dark:text-rose-300" : ""}>{dateTime(d, loc, org.timezone)}</span>;
  return (
    <>
      <PageHeader title={t("leads.title")} subtitle={t("leads.shown", { n: total })} actions={<>{isManager(user) && <ImportLeads />}<NewLead /></>} />
      <form className="mb-3 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        <input name="q" type="search" defaultValue={sp.q} aria-label={t("leads.searchPh")} placeholder={t("leads.searchPh")} className="input col-span-2 sm:w-72" />
        {sp.stage && <input type="hidden" name="stage" value={sp.stage} />}
        <select name="view" aria-label={t("leads.view")} defaultValue={sp.view ?? ""} className="input sm:w-auto">
          <option value="">{t("leads.viewAll")}</option>
          {VIEWS.map((v) => <option key={v} value={v}>{t(`leads.view.${v}`)}</option>)}
        </select>
        <select name="source" aria-label={t("leads.colSource")} defaultValue={sp.source ?? ""} className="input sm:w-auto">
          <option value="">{t("leads.anySource")}</option>
          {sources.map((s) => <option key={s.source} value={s.source}>{sourceLabel(t, s.source)}</option>)}
        </select>
        <select name="sort" aria-label={t("leads.sortBy")} defaultValue={sp.sort ?? ""} className="input sm:w-auto">
          <option value="">{t("leads.newest")}</option>
          <option value="score">{t("leads.highestScore")}</option>
        </select>
        <button className="btn-secondary">{t("common.filter")}</button>
      </form>
      <TabStrip label={t("leads.colStage")} className="-mx-4 mb-4 flex border-b border-border px-4 md:mx-0 md:px-0">
        {["", ...STAGES, "SPAM"].map((s) => {
          const on = (sp.stage ?? "") === s;
          return <Link key={s} href={qs({ stage: s || undefined })} aria-current={on ? "page" : undefined} className={`flex min-h-10 shrink-0 items-center border-b-2 px-3 text-sm ${on ? "border-brand font-semibold" : "border-transparent text-muted hover:text-foreground"}`}>{s ? t(`stage.${s}` as Key) : t("common.all")}</Link>;
        })}
      </TabStrip>
      {leads.length === 0 ? (
        <div className="card">
          <Empty action={filtered ? <Link href="/app/leads" className="btn-secondary">{t("leads.clear")}</Link> : <Link href="/app/settings?tab=developers" className="btn-secondary">{t("dash.getForm")}</Link>}>{filtered ? t("leads.noMatch") : t("leads.empty")}</Empty>
        </div>
      ) : (
        <div data-tour="leads-list" className="card">
          {/* phones and tablets: one tappable row per lead instead of a sideways-scrolling table */}
          <ul className="divide-y divide-border xl:hidden">
            {leads.map((l) => (
              <li key={l.id}>
                <Link href={`/app/leads/${l.id}`} className="block px-4 py-3 text-sm active:bg-background">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0"><div className="truncate font-medium">{l.name}</div><div className="truncate text-xs text-muted">{l.phoneNormalized ?? l.phone ?? l.email}</div></div>
                    <ScoreBadge score={l.score} />
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                    <StageBadge stage={l.stage} />
                    <span>{[looking(l), l.budgetMax ? money(l.budgetMax, org.currency) : null].filter(Boolean).join(" · ")}</span>
                  </div>
                  <div className="mt-1.5 text-xs text-muted">
                    {l.assignedTo?.name ?? t("common.unassigned")} · {l.nextFollowUpAt ? <>{t("leads.fFollowUp")}: {followUp(l.nextFollowUpAt)}</> : l.lastContactedAt ? t("dash.lastContact", { t: timeAgo(l.lastContactedAt, loc) }) : t("dash.notContacted")}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
          <table className={`${TABLE} ${STICKY} hidden xl:table [&_th]:whitespace-normal! [&_th]:align-bottom`}>
            <thead>
              <tr>
                <th className="rounded-tl-lg">{t("leads.colLead")}</th><th>{t("leads.colStage")}</th><th className={NUM}>{t("leads.colScore")}</th><th>{t("leads.colLooking")}</th><th className={NUM}>{t("leads.fBudgetMax")}</th><th className="max-[1400px]:hidden">{t("leads.colSource")}</th><th>{t("leads.colAgent")}</th><th>{t("leads.fFollowUp")}</th><th className="rounded-tr-lg">{t("leads.colLastContact")}</th>
              </tr>
            </thead>
            <tbody>
              {leads.map((l) => (
                <tr key={l.id} className="hover:bg-background">
                  <td><Link href={`/app/leads/${l.id}`} className="font-medium whitespace-nowrap hover:underline">{l.name}</Link><div className="text-xs text-muted">{l.phoneNormalized ?? l.phone ?? l.email}</div></td>
                  <td><StageBadge stage={l.stage} /></td>
                  <td className={NUM}><ScoreBadge score={l.score} />{l.winProb != null && <div className="text-xs whitespace-nowrap text-muted">{t("ml.win")} {Math.round(l.winProb * 100)}%</div>}</td>
                  <td>{looking(l)}</td>
                  <td className={NUM}>{l.budgetMax ? money(l.budgetMax, org.currency) : ""}</td>
                  <td className="max-[1400px]:hidden">{sourceLabel(t, l.source)}</td>
                  <td>{l.assignedTo?.name ?? <span className="text-muted">{t("common.unassigned")}</span>}</td>
                  <td className="whitespace-nowrap">{l.nextFollowUpAt && followUp(l.nextFollowUpAt)}</td>
                  <td className="text-muted">{l.lastContactedAt ? timeAgo(l.lastContactedAt, loc) : t("common.never")}{l.heatScore >= 3 && <div className="text-xs text-foreground">{t("leads.engaged")}</div>}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {pages > 1 && (
            <div className="flex items-center justify-between border-t border-border px-4 py-2.5 text-sm">
              <span className="text-muted">{t("common.pageOf", { n: page, total: pages })}</span>
              <span className="flex gap-2">
                {page > 1 && <Link className="btn-secondary" href={qs({ page: String(page - 1) })}>{t("common.previous")}</Link>}
                {page < pages && <Link className="btn-secondary" href={qs({ page: String(page + 1) })}>{t("common.next")}</Link>}
              </span>
            </div>
          )}
        </div>
      )}
    </>
  );
}
