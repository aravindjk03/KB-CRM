import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { money } from "@/lib/format";
import { Card, Empty, Figures, StageBadge } from "@/components/ui";
import { date } from "@/components/labels";
import { PartnerSubmit } from "./submit";
import { brandStyle } from "@/lib/brand";
import { getT } from "@/i18n/server";
import { LanguageSwitcher } from "@/i18n/client";
import { LOCALE } from "@/i18n";

export const metadata = { title: "Partner portal", robots: { index: false, follow: false } };

export default async function PartnerPortal({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const { t, lang } = await getT();
  const partner = await db.channelPartner.findUnique({ where: { portalToken: token }, include: { organization: true, leads: { orderBy: { createdAt: "desc" } } } });
  if (!partner || !partner.active) notFound();
  const org = partner.organization;
  const won = partner.leads.filter((l) => l.stage === "CLOSED_WON" || l.stage === "BOOKED");
  const earned = won.reduce((s, l) => s + Math.round(((l.dealValue ?? 0) * partner.commissionPct) / 100), 0);
  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-6 sm:py-10" style={brandStyle(org.brandColor)}>
      <div className="mb-6 flex flex-col-reverse items-start gap-4 sm:flex-row sm:justify-between">
        <div>
          <p className="text-sm font-medium text-muted">{org.name}</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">{t("portal.partnerTitle")}</h1>
          <p className="mt-1 max-w-xl text-sm text-muted">{t("portal.partnerSub", { name: partner.name })}</p>
        </div>
        <LanguageSwitcher />
      </div>
      <Figures
        className="mb-4 grid-cols-1! sm:grid-cols-3!"
        items={[
          { label: t("portal.clients"), value: partner.leads.length },
          { label: t("portal.closed"), value: won.length },
          { label: t("portal.commission", { n: partner.commissionPct }), value: money(earned, org.currency) },
        ]}
      />
      <div className="grid items-start gap-4 md:grid-cols-2">
        <Card title={t("portal.register")}><PartnerSubmit token={token} /></Card>
        <Card flush title={t("portal.yourClients")} count={partner.leads.length}>
          {partner.leads.length === 0 ? <Empty>{t("portal.noClients")}</Empty> : (
            <ul className="divide-y divide-border text-sm">
              {partner.leads.map((l) => (
                <li key={l.id} className="flex items-center justify-between gap-3 px-4 py-2.5"><span className="min-w-0"><span className="block truncate font-medium">{l.name}</span><span className="block text-xs text-muted">{t("portal.registered", { date: date(l.createdAt, LOCALE[lang], org.timezone) })}</span></span><StageBadge stage={l.stage} /></li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </main>
  );
}
