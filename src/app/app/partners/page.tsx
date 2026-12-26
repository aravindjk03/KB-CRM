import { redirect } from "next/navigation";
import { requireUser, isManager } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card, Empty, PageHeader } from "@/components/ui";
import { appUrl } from "@/lib/settings";
import { money } from "@/lib/format";
import { CopyField } from "@/components/client";
import { NewPartner, NewOwner } from "./forms";
import { getT } from "@/i18n/server";

export const metadata = { title: "Partners & owners" };

export default async function PartnersPage() {
  const user = await requireUser();
  const { t } = await getT();
  if (!isManager(user)) redirect("/app");
  const org = user.organization;
  const [partners, owners] = await Promise.all([
    db.channelPartner.findMany({ where: { organizationId: org.id }, include: { leads: { select: { stage: true, dealValue: true } } }, orderBy: { createdAt: "desc" } }),
    db.propertyOwner.findMany({ where: { organizationId: org.id }, include: { properties: { select: { id: true, title: true, views: true } } }, orderBy: { createdAt: "desc" } }),
  ]);
  return (
    <>
      <PageHeader title={t("partners.title")} subtitle={t("partners.subtitle")} />
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card flush title={t("partners.partners")} count={partners.length} actions={<NewPartner />}>
          {partners.length === 0 ? <Empty>{t("partners.noPartners")}</Empty> : (
            <ul className="divide-y divide-border">
              {partners.map((p) => {
                const won = p.leads.filter((l) => l.stage === "CLOSED_WON" || l.stage === "BOOKED");
                const revenue = won.reduce((s, l) => s + (l.dealValue ?? 0), 0);
                return (
                  <li key={p.id} className="space-y-3 p-4">
                    <div className="flex items-start justify-between gap-3 text-sm">
                      <div className="min-w-0"><div className="font-semibold">{p.name}</div><div className="text-xs text-muted">{p.company && `${p.company} · `}{t("partners.stats", { leads: p.leads.length, closed: won.length })}</div></div>
                      <div className="shrink-0 text-right"><div className="font-semibold tabular-nums">{money(Math.round((revenue * p.commissionPct) / 100), org.currency)}</div><div className="text-xs text-muted">{t("partners.commissionAt", { n: p.commissionPct })}</div></div>
                    </div>
                    <CopyField label={t("partners.link")} value={appUrl(`/portal/partner/${p.portalToken}`)} />
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
        <Card flush title={t("partners.owners")} count={owners.length} actions={<NewOwner />}>
          {owners.length === 0 ? <Empty>{t("partners.noOwners")}</Empty> : (
            <ul className="divide-y divide-border">
              {owners.map((o) => (
                <li key={o.id} className="space-y-3 p-4">
                  <div className="text-sm"><div className="font-semibold">{o.name}</div><div className="text-xs text-muted">{t("partners.ownerStats", { n: o.properties.length, views: o.properties.reduce((s, p) => s + p.views, 0) })}</div></div>
                  <CopyField label={t("partners.link")} value={appUrl(`/portal/owner/${o.portalToken}`)} />
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
