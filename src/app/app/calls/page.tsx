import Link from "next/link";
import { requireUser, leadScope } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader, Badge, Empty, Stat } from "@/components/ui";
import { timeAgo } from "@/lib/format";

export const metadata = { title: "Calls" };

export default async function CallsPage() {
  const user = await requireUser();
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
      <PageHeader title="Calls" subtitle="AI agent and click-to-call history with recordings, transcripts and AI summaries." />
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Calls (last 200)" value={calls.length} />
        <Stat label="Connected" value={connected} hint={calls.length ? `${Math.round((connected / calls.length) * 100)}% connect rate` : undefined} />
        <Stat label="Visits booked on call" value={booked} />
        <Stat label="Top objection" value={<span className="text-base">{topObj[0]?.[0] ?? "—"}</span>} hint={topObj.slice(1, 4).map((o) => o[0]).join(", ")} />
      </div>
      {calls.length === 0 ? <Empty>No calls yet. New leads get an AI call automatically once Twilio is connected.</Empty> : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="border-b border-border text-left text-xs text-muted"><tr><th className="p-3">Lead</th><th className="p-3">Type</th><th className="p-3">Status</th><th className="p-3">Outcome</th><th className="p-3">Summary</th><th className="p-3">When</th></tr></thead>
            <tbody className="divide-y divide-border">
              {calls.map((c) => (
                <tr key={c.id} className="align-top">
                  <td className="p-3">{c.lead ? <Link className="font-medium hover:text-brand" href={`/app/leads/${c.lead.id}`}>{c.lead.name}</Link> : "—"}</td>
                  <td className="p-3">{c.mode === "ai" ? "🤖 AI" : "👤 Agent"} · {c.direction.toLowerCase()}</td>
                  <td className="p-3">{c.status}{c.durationSec ? ` · ${c.durationSec}s` : ""}</td>
                  <td className="p-3">{c.outcome ? <Badge tone={["visit_booked", "qualified", "transferred"].includes(c.outcome) ? "green" : "gray"}>{c.outcome}</Badge> : "—"}{c.sentiment && <div className="mt-1 text-xs text-muted">{c.sentiment}</div>}</td>
                  <td className="max-w-md p-3 text-xs">{c.summary ?? "—"}</td>
                  <td className="p-3 text-xs text-muted">{timeAgo(c.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
