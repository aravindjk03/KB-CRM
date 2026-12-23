import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { STAGE_LABEL, money } from "@/lib/format";
import { PartnerSubmit } from "./submit";
import { brandStyle } from "@/lib/brand";

export const metadata = { title: "Partner portal", robots: { index: false, follow: false } };

export default async function PartnerPortal({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const partner = await db.channelPartner.findUnique({ where: { portalToken: token }, include: { organization: true, leads: { orderBy: { createdAt: "desc" } } } });
  if (!partner || !partner.active) notFound();
  const org = partner.organization;
  const won = partner.leads.filter((l) => l.stage === "CLOSED_WON" || l.stage === "BOOKED");
  const earned = won.reduce((s, l) => s + Math.round(((l.dealValue ?? 0) * partner.commissionPct) / 100), 0);
  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-8" style={brandStyle(org.brandColor)}>
      <h1 className="text-2xl font-semibold">{org.name} — Partner portal</h1>
      <p className="text-sm text-muted">Welcome, {partner.name}. Register clients here; ownership is timestamped so commissions are never disputed.</p>
      <div className="mt-6 grid gap-3 sm:grid-cols-3">
        <div className="card p-4"><div className="text-xs text-muted">Clients registered</div><div className="text-2xl font-semibold">{partner.leads.length}</div></div>
        <div className="card p-4"><div className="text-xs text-muted">Closed</div><div className="text-2xl font-semibold">{won.length}</div></div>
        <div className="card p-4"><div className="text-xs text-muted">Commission earned ({partner.commissionPct}%)</div><div className="text-2xl font-semibold">{money(earned, org.currency)}</div></div>
      </div>
      <div className="mt-6 grid gap-6 md:grid-cols-2">
        <section className="card p-5"><h2 className="mb-3 font-semibold">Register a client</h2><PartnerSubmit token={token} /></section>
        <section className="card p-5">
          <h2 className="mb-3 font-semibold">Your clients</h2>
          <ul className="divide-y divide-border text-sm">
            {partner.leads.map((l) => (
              <li key={l.id} className="flex justify-between py-2"><span>{l.name}<span className="block text-xs text-muted">registered {l.createdAt.toLocaleDateString()}</span></span><span className="text-xs">{STAGE_LABEL[l.stage]}</span></li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
