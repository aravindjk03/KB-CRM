import Link from "next/link";
import { requireUser, leadScope } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader, Badge, Empty } from "@/components/ui";
import { timeAgo } from "@/lib/format";
import { getT } from "@/i18n/server";
import { LOCALE } from "@/i18n";
import { Bot } from "lucide-react";

export const metadata = { title: "Inbox" };

export default async function InboxPage() {
  const user = await requireUser();
  const { t, lang } = await getT();
  const loc = LOCALE[lang];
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
      <PageHeader title={t("inbox.title")} subtitle={t("inbox.subtitle")} />
      {threads.size === 0 ? <Empty>{t("inbox.empty")}</Empty> : (
        <div className="card divide-y divide-border">
          {[...threads.values()].map((msgs) => {
            const last = msgs[0];
            const waiting = last.direction === "INBOUND";
            return (
              <Link key={last.leadId} href={`/app/leads/${last.leadId}`} className="flex items-start gap-3 p-4 hover:bg-background">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand/10 text-sm font-semibold text-brand ring-1 ring-brand/20">{last.lead!.name[0]}</div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium">{last.lead!.name}</span>
                    <span className="text-xs text-muted">{timeAgo(last.createdAt, loc)}</span>
                  </div>
                  <p className="truncate text-sm text-muted">
                    {last.direction === "OUTBOUND" ? (last.aiGenerated ? <Bot className="mr-1 inline h-3.5 w-3.5 text-brand" /> : `${t("inbox.you")}: `) : ""}{last.body}
                  </p>
                  <div className="mt-1 flex gap-1">
                    <Badge tone={last.channel === "WHATSAPP" ? "green" : last.channel === "EMAIL" ? "blue" : "gray"}>{last.channel.toLowerCase()}</Badge>
                    {waiting && <Badge tone="amber">{t("inbox.awaiting")}</Badge>}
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
