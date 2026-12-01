import { redirect } from "next/navigation";
import { requireUser, isManager } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card, PageHeader, Empty } from "@/components/ui";
import { appUrl } from "@/lib/settings";
import { money } from "@/lib/format";
import { CopyField } from "@/components/client";
import { NewPartner, NewOwner } from "./forms";
import { getT } from "@/i18n/server";
import { Handshake, Home } from "lucide-react";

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
      <div className="grid gap-6 lg:grid-cols-2">
        <Card icon={Handshake} title="Channel partners / brokers" actions={<NewPartner />}>
          {partners.length === 0 ? <Empty>No partners yet.</Empty> : (
            <ul className="space-y-5">
              {partners.map((p) => {
                const won = p.leads.filter((l) => l.stage === "CLOSED_WON" || l.stage === "BOOKED");
                const revenue = won.reduce((s, l) => s + (l.dealValue ?? 0), 0);
                return (
                  <li key={p.id} className="space-y-2">
                    <div className="text-sm"><b>{p.name}</b> {p.company && <span className="text-muted">· {p.company}</span>}</div>
                    <div className="text-xs text-muted">{p.leads.length} leads · {won.length} closed · commission due ≈ {money(Math.round((revenue * p.commissionPct) / 100), org.currency)} ({p.commissionPct}%)</div>
                    <CopyField value={appUrl(`/portal/partner/${p.portalToken}`)} />
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
        <Card icon={Home} title="Property owners / landlords" actions={<NewOwner />}>
          {owners.length === 0 ? <Empty>No owners yet.</Empty> : (
            <ul className="space-y-5">
              {owners.map((o) => (
                <li key={o.id} className="space-y-2">
                  <div className="text-sm"><b>{o.name}</b> <span className="text-xs text-muted">· {o.properties.length} listing(s), {o.properties.reduce((s, p) => s + p.views, 0)} views</span></div>
                  <CopyField value={appUrl(`/portal/owner/${o.portalToken}`)} />
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
