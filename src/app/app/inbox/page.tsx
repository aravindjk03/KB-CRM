import Link from "next/link";
import { requireUser, leadScope } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader, Badge, Empty } from "@/components/ui";
import { timeAgo } from "@/lib/format";

export const metadata = { title: "Inbox" };

export default async function InboxPage() {
  const user = await requireUser();
  const messages = await db.message.findMany({
    where: { organizationId: user.organizationId, lead: leadScope(user) },
    orderBy: { createdAt: "desc" },
    take: 400,
    include: { lead: { select: { id: true, name: true, stage: true } } },
  });
  const threads = new Map<string, typeof messages>();
  for (const m of messages) if (m.lead) threads.set(m.lead.id, [...(threads.get(m.lead.id) ?? []), m]);
  return (
    <>
      <PageHeader title="Inbox" subtitle="WhatsApp, SMS and email conversations. The AI assistant replies instantly; it steps back for 30 minutes whenever you reply yourself." />
      {threads.size === 0 ? <Empty>No conversations yet.</Empty> : (
        <div className="card divide-y divide-border">
          {[...threads.values()].map((msgs) => {
            const last = msgs[0];
            const waiting = last.direction === "INBOUND";
            return (
              <Link key={last.leadId} href={`/app/leads/${last.leadId}`} className="flex items-start gap-3 p-4 hover:bg-background">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand/15 font-semibold text-brand">{last.lead!.name[0]}</div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium">{last.lead!.name}</span>
                    <span className="text-xs text-muted">{timeAgo(last.createdAt)}</span>
                  </div>
                  <p className="truncate text-sm text-muted">
                    {last.direction === "OUTBOUND" ? (last.aiGenerated ? "🤖 " : "You: ") : ""}{last.body}
                  </p>
                  <div className="mt-1 flex gap-1">
                    <Badge tone={last.channel === "WHATSAPP" ? "green" : last.channel === "EMAIL" ? "blue" : "gray"}>{last.channel.toLowerCase()}</Badge>
                    {waiting && <Badge tone="amber">awaiting reply</Badge>}
                    {last.status === "failed" || last.status === "not_configured" ? <Badge tone="red">{last.status.replace("_", " ")}</Badge> : null}
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </>
  );
}
