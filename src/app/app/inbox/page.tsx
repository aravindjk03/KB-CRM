import Link from "next/link";
import { requireUser, leadScope } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader, Badge, Empty } from "@/components/ui";
import { label } from "@/components/labels";
import { timeAgo } from "@/lib/format";
import { getT } from "@/i18n/server";
import { LOCALE } from "@/i18n";

export const metadata = { title: "Inbox" };

export default async function InboxPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const user = await requireUser();
  const { t, lang } = await getT();
  const loc = LOCALE[lang];
  const { show } = await searchParams;
  const messages = await db.message.findMany({
    where: { organizationId: user.organizationId, lead: leadScope(user) },
    orderBy: { createdAt: "desc" },
    take: 400,
    include: { lead: { select: { id: true, name: true, stage: true } } },
  });
  const latest = new Map<string, (typeof messages)[number]>();
  for (const m of messages) if (m.lead && !latest.has(m.lead.id)) latest.set(m.lead.id, m);
  const all = [...latest.values()];
  const waiting = all.filter((m) => m.direction === "INBOUND");
  const rows = show === "waiting" ? waiting : all;
  const tabs = [
    { href: "/app/inbox", on: show !== "waiting", text: t("common.all"), n: all.length },
    { href: "/app/inbox?show=waiting", on: show === "waiting", text: t("inbox.awaiting"), n: waiting.length },
  ];
  return (
    <>
      <PageHeader title={t("inbox.title")} subtitle={t("inbox.subtitle")} />
      <nav aria-label={t("inbox.title")} className="mb-4 flex border-b border-border">
        {tabs.map((x) => <Link key={x.href} href={x.href} aria-current={x.on ? "page" : undefined} className={`flex min-h-10 items-center gap-2 border-b-2 px-3 text-sm ${x.on ? "border-brand font-semibold" : "border-transparent text-muted hover:text-foreground"}`}>{x.text}<span className="font-normal text-muted tabular-nums">{x.n}</span></Link>)}
      </nav>
      <div className="card">
        {rows.length === 0 ? (
          <Empty action={all.length === 0 && <Link href="/app/leads" className="btn-secondary">{t("common.openLeads")}</Link>}>{all.length === 0 ? t("inbox.empty") : t("inbox.noneWaiting")}</Empty>
        ) : (
          <ul className="divide-y divide-border">
            {rows.map((m) => (
              <li key={m.id}>
                <Link href={`/app/leads/${m.leadId}`} className="grid gap-x-4 gap-y-0.5 px-4 py-3 text-sm hover:bg-background md:grid-cols-[13rem_1fr_auto]">
                  <span className={`truncate ${m.direction === "INBOUND" ? "font-semibold" : "font-medium"}`}>{m.lead!.name}</span>
                  <span className="truncate text-muted">
                    {m.direction === "OUTBOUND" && `${m.aiGenerated ? t("inbox.assistant") : t("inbox.you")}: `}{m.body}
                  </span>
                  <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted max-md:[&>span]:whitespace-normal md:justify-end">
                    {m.direction === "INBOUND" && show !== "waiting" && <Badge tone="amber">{t("inbox.awaiting")}</Badge>}
                    {(m.status === "failed" || m.status === "not_configured") && <Badge tone="red">{label(t, "msgStatus", m.status)}</Badge>}
                    <span>{label(t, "channel", m.channel)}</span>
                    <span className="ml-auto whitespace-nowrap md:ml-0 md:w-32 md:text-right">{timeAgo(m.createdAt, loc)}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
