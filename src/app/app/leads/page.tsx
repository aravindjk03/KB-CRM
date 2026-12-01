import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { requireUser, leadScope, isManager } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader, StageBadge, ScoreBadge, Empty, Badge } from "@/components/ui";
import { STAGES, STAGE_LABEL, money, timeAgo } from "@/lib/format";
import { NewLead, ImportLeads } from "./lead-forms";

export const metadata = { title: "Leads" };

export default async function LeadsPage({ searchParams }: { searchParams: Promise<{ q?: string; stage?: string; sort?: string; source?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const where: Prisma.LeadWhereInput = {
    ...leadScope(user),
    ...(sp.stage === "SPAM" ? { isSpam: true } : { isSpam: false }),
    ...(sp.stage && sp.stage !== "SPAM" ? { stage: sp.stage as never } : {}),
    ...(sp.source ? { source: { startsWith: sp.source } } : {}),
    ...(sp.q ? { AND: [{ OR: [{ name: { contains: sp.q, mode: "insensitive" } }, { phone: { contains: sp.q } }, { email: { contains: sp.q, mode: "insensitive" } }, { locations: { has: sp.q } }] }] } : {}),
  };
  const leads = await db.lead.findMany({
    where,
    orderBy: sp.sort === "score" ? [{ score: "desc" }] : [{ createdAt: "desc" }],
    take: 300,
    include: { assignedTo: { select: { name: true } } },
  });
  const qs = (o: Record<string, string | undefined>) => {
    const p = new URLSearchParams(Object.entries({ ...sp, ...o }).filter(([, v]) => v) as [string, string][]);
    return `?${p}`;
  };
  return (
    <>
      <PageHeader title="Leads" subtitle={`${leads.length} shown`} actions={<>{isManager(user) && <ImportLeads />}<NewLead /></>} />
      <form className="mb-4 flex flex-wrap gap-2">
        <input name="q" defaultValue={sp.q} placeholder="Search name, phone, email, area…" className="input max-w-xs" />
        {sp.stage && <input type="hidden" name="stage" value={sp.stage} />}
        <select name="sort" defaultValue={sp.sort} className="input w-auto">
          <option value="">Newest first</option>
          <option value="score">Highest score</option>
        </select>
        <button className="btn-secondary">Filter</button>
      </form>
      <div className="mb-4 flex gap-1 overflow-x-auto pb-1">
        <Link href={qs({ stage: undefined })} className={`btn shrink-0 ${!sp.stage ? "bg-brand text-white" : "btn-ghost"}`}>All</Link>
        {[...STAGES, "SPAM"].map((s) => (
          <Link key={s} href={qs({ stage: s })} className={`btn shrink-0 ${sp.stage === s ? "bg-brand text-white" : "btn-ghost"}`}>{STAGE_LABEL[s] ?? "Spam"}</Link>
        ))}
      </div>
      {leads.length === 0 ? (
        <Empty>No leads match. Add one, import a CSV, or connect your website widget.</Empty>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[800px] text-sm">
            <thead className="border-b border-border text-left text-xs text-muted">
              <tr>
                <th className="p-3">Lead</th><th className="p-3">Stage</th><th className="p-3">Score</th><th className="p-3">Looking for</th><th className="p-3">Source</th><th className="p-3">Agent</th><th className="p-3">Last contact</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {leads.map((l) => (
                <tr key={l.id} className="hover:bg-background">
                  <td className="p-3">
                    <Link href={`/app/leads/${l.id}`} className="font-medium hover:text-brand">{l.name}</Link>
                    <div className="text-xs text-muted">{l.phoneNormalized ?? l.phone ?? l.email}</div>
                  </td>
                  <td className="p-3"><StageBadge stage={l.stage} /></td>
                  <td className="p-3"><ScoreBadge score={l.score} />{l.heatScore >= 3 && <span className="ml-1" title="Actively opening links">📈</span>}</td>
                  <td className="p-3 text-xs">
                    {[l.intent, l.bedrooms ? `${l.bedrooms}BHK` : null, l.locations.slice(0, 2).join(", ")].filter(Boolean).join(" · ")}
                    {l.budgetMax ? <div className="text-muted">≤ {money(l.budgetMax, user.organization.currency)}</div> : null}
                  </td>
                  <td className="p-3"><Badge>{l.source}</Badge></td>
                  <td className="p-3 text-xs">{l.assignedTo?.name ?? <span className="text-muted">Unassigned</span>}</td>
                  <td className="p-3 text-xs text-muted">{timeAgo(l.lastContactedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
