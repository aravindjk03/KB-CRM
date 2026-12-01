import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card, Badge, StageBadge } from "@/components/ui";
import { money } from "@/lib/format";
import { appUrl } from "@/lib/settings";
import { matchScore } from "@/lib/matching";
import { CopyField } from "@/components/client";
import { PropertyForm } from "../property-form";
import { AiCopy, Negotiation } from "./property-ai";

export default async function PropertyPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const org = user.organization;
  const p = await db.property.findFirst({
    where: { id: (await params).id, organizationId: org.id },
    include: { owner: true, interests: { include: { lead: true }, orderBy: { matchScore: "desc" } }, visits: { include: { lead: true }, orderBy: { scheduledAt: "desc" } } },
  });
  if (!p) notFound();
  const owners = await db.propertyOwner.findMany({ where: { organizationId: org.id }, select: { id: true, name: true } });
  const leads = await db.lead.findMany({ where: { organizationId: org.id, isSpam: false, stage: { notIn: ["CLOSED_WON"] } }, take: 2000 });
  const matches = leads
    .map((l) => ({ l, s: matchScore(l, p) }))
    .filter((x) => x.s >= 60 && !p.interests.some((i) => i.leadId === x.l.id))
    .sort((a, b) => b.s - a.s)
    .slice(0, 10);
  return (
    <>
      <Link href="/app/properties" className="text-xs text-muted hover:text-brand">← Properties</Link>
      <div className="mb-6 mt-1 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">{p.title}</h1>
          <p className="text-sm text-muted">{p.locality}, {p.city} · {p.propertyType} · {p.listingType === "RENT" ? "for rent" : "for sale"} · {p.views} views</p>
        </div>
        <div className="flex gap-2">
          <Link href={`/p/${org.slug}/${p.id}`} target="_blank" className="btn-secondary">Public page ↗</Link>
          <PropertyForm owners={owners} initial={JSON.parse(JSON.stringify(p))} />
        </div>
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {p.images.length > 0 && (
            <div className="flex gap-2 overflow-x-auto">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {p.images.map((src) => <img key={src} src={src} alt="" className="h-48 rounded-lg object-cover" />)}
            </div>
          )}
          <Card title="Details">
            <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
              <div><dt className="text-muted">Price</dt><dd className="font-semibold">{money(p.price, org.currency)}{p.listingType === "RENT" ? "/mo" : ""}</dd></div>
              {p.previousPrice && <div><dt className="text-muted">Previous</dt><dd className="line-through">{money(p.previousPrice, org.currency)}</dd></div>}
              <div><dt className="text-muted">Status</dt><dd><Badge>{p.status}</Badge></dd></div>
              <div><dt className="text-muted">Bedrooms</dt><dd>{p.bedrooms ?? "—"}</dd></div>
              <div><dt className="text-muted">Area</dt><dd>{p.areaSqft ? `${p.areaSqft} sqft` : "—"}</dd></div>
              <div><dt className="text-muted">Per sqft</dt><dd>{p.areaSqft ? money(Math.round(p.price / p.areaSqft), org.currency) : "—"}</dd></div>
              <div><dt className="text-muted">Owner</dt><dd>{p.owner?.name ?? "—"}</dd></div>
            </dl>
            {p.amenities.length > 0 && <div className="mt-3 flex flex-wrap gap-1">{p.amenities.map((a) => <Badge key={a}>{a}</Badge>)}</div>}
            {p.description && <p className="mt-3 whitespace-pre-line text-sm">{p.description}</p>}
          </Card>
          <AiCopy propertyId={p.id} />
          <Negotiation propertyId={p.id} currency={org.currency} />
        </div>
        <div className="space-y-6">
          <Card title="Share">
            <CopyField value={appUrl(`/p/${org.slug}/${p.id}`)} label="Public link (enquiries flow into the CRM)" />
            <div className="mt-3"><CopyField value={`<script src="${appUrl("/widget.js")}" data-agency="${org.slug}" data-property="${p.id}" async></script>`} label="Widget for this listing" /></div>
          </Card>
          <Card title={`Interested leads (${p.interests.length})`}>
            <ul className="space-y-2 text-sm">
              {p.interests.map((i) => (
                <li key={i.leadId} className="flex justify-between gap-2"><Link className="hover:text-brand" href={`/app/leads/${i.leadId}`}>{i.lead.name}</Link><span className="flex gap-1"><Badge>{i.status}</Badge><StageBadge stage={i.lead.stage} /></span></li>
              ))}
            </ul>
          </Card>
          <Card title="Other matching leads">
            {matches.length === 0 ? <p className="text-sm text-muted">No other strong matches.</p> : (
              <ul className="space-y-2 text-sm">
                {matches.map(({ l, s }) => <li key={l.id} className="flex justify-between"><Link className="hover:text-brand" href={`/app/leads/${l.id}`}>{l.name}</Link><Badge tone="purple">{s}%</Badge></li>)}
              </ul>
            )}
          </Card>
          <Card title="Visits">
            {p.visits.length === 0 ? <p className="text-sm text-muted">No visits yet.</p> : (
              <ul className="space-y-2 text-sm">{p.visits.map((v) => <li key={v.id}>{v.lead.name} · {v.scheduledAt.toLocaleDateString()} · <Badge>{v.status}</Badge>{v.rating ? ` · ${v.rating}/5` : ""}</li>)}</ul>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
