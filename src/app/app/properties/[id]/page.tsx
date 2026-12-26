import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card, Badge, Empty, PageHeader, StageBadge, Rating } from "@/components/ui";
import { dateTime, label } from "@/components/labels";
import { money } from "@/lib/format";
import { appUrl } from "@/lib/settings";
import { aiConfigured } from "@/lib/ai";
import { matchScore } from "@/lib/matching";
import { CopyField } from "@/components/client";
import { getT } from "@/i18n/server";
import { LOCALE } from "@/i18n";
import { PropertyForm } from "../property-form";
import { AiCopy, Negotiation } from "./property-ai";

export const metadata = { title: "Property" };

export default async function PropertyPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { t, lang } = await getT();
  const loc = LOCALE[lang];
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
  const facts: [string, React.ReactNode][] = [
    [t("props.fPrice"), <>{money(p.price, org.currency)}{p.listingType === "RENT" && t("props.perMonth")}{p.previousPrice && <span className="ml-2 font-normal text-muted line-through">{money(p.previousPrice, org.currency)}</span>}</>],
    [t("props.fStatus"), <Badge key="s" tone={p.status === "AVAILABLE" ? "green" : p.status === "ON_HOLD" ? "amber" : "gray"}>{label(t, "propStatus", p.status)}</Badge>],
    [t("props.fType"), label(t, "propType", p.propertyType)],
    ...(p.bedrooms ? [[t("leads.fBedrooms"), p.bedrooms] as [string, React.ReactNode]] : []),
    ...(p.bathrooms ? [[t("props.fBathrooms"), p.bathrooms] as [string, React.ReactNode]] : []),
    ...(p.areaSqft ? [[t("props.fArea"), t("props.sqft", { n: p.areaSqft.toLocaleString("en-IN") })], ...(p.listingType === "RENT" ? [] : [[t("props.perSqft"), money(Math.round(p.price / p.areaSqft), org.currency)]])] as [string, React.ReactNode][] : []),
    ...(p.owner ? [[t("props.fOwner"), p.owner.name] as [string, React.ReactNode]] : []),
    [t("props.colViews"), p.views],
  ];
  const ai = aiConfigured(org);
  return (
    <>
      <PageHeader
        back={{ href: "/app/properties", label: t("nav.properties") }}
        title={p.title}
        subtitle={`${p.locality}, ${p.city} · ${p.listingType === "RENT" ? t("props.forRent") : t("props.forSale")}`}
        actions={
          <>
            <Link href={`/p/${org.slug}/${p.id}`} target="_blank" className="btn-secondary">{t("props.publicPage")}</Link>
            <PropertyForm owners={owners} initial={JSON.parse(JSON.stringify(p))} />
          </>
        }
      />
      <div className="grid items-start gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Card title={t("props.details")}>
            {p.images.length > 0 && (
              <div className="mb-4 flex gap-2 overflow-x-auto">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {p.images.map((src) => <img key={src} src={src} alt="" className="h-48 rounded-md border border-border object-cover" />)}
              </div>
            )}
            <dl className="grid grid-cols-2 gap-x-4 gap-y-4 text-sm sm:grid-cols-4">
              {facts.map(([k, v]) => <div key={k}><dt className="mb-0.5 text-xs text-muted">{k}</dt><dd className="font-medium">{v}</dd></div>)}
            </dl>
            {p.amenities.length > 0 && <p className="mt-4 border-t border-border pt-4 text-sm"><span className="mb-0.5 block text-xs text-muted">{t("props.amenities")}</span>{p.amenities.join(", ")}</p>}
            {p.description && <p className="mt-4 border-t border-border pt-4 text-sm whitespace-pre-line">{p.description}</p>}
          </Card>
          <Card flush title={t("props.interested")} count={p.interests.length}>
            {p.interests.length === 0 ? <Empty>{t("props.noInterested")}</Empty> : (
              <ul className="divide-y divide-border text-sm">
                {p.interests.map((i) => (
                  <li key={i.leadId} className="flex items-center justify-between gap-3 px-4 py-2.5"><Link className="truncate font-medium hover:underline" href={`/app/leads/${i.leadId}`}>{i.lead.name}</Link><span className="flex shrink-0 items-center gap-3"><span className="text-xs text-muted">{label(t, "interest", i.status)}</span><StageBadge stage={i.lead.stage} /></span></li>
                ))}
              </ul>
            )}
          </Card>
          <Card flush title={t("props.matches")} count={matches.length}>
            {matches.length === 0 ? <Empty>{t("props.noMatches")}</Empty> : (
              <ul className="divide-y divide-border text-sm">
                {matches.map(({ l, s }) => <li key={l.id} className="flex items-center justify-between gap-3 px-4 py-2.5"><Link className="truncate font-medium hover:underline" href={`/app/leads/${l.id}`}>{l.name}</Link><span className="shrink-0 text-xs text-muted tabular-nums">{t("lead.match", { n: s })}</span></li>)}
              </ul>
            )}
          </Card>
        </div>
        <div className="space-y-4">
          <Card flush title={t("lead.visits")} count={p.visits.length}>
            {p.visits.length === 0 ? <Empty>{t("lead.noVisitsYet")}</Empty> : (
              <ul className="divide-y divide-border text-sm">
                {p.visits.map((v) => (
                  <li key={v.id} className="flex items-start justify-between gap-3 px-4 py-2.5">
                    <span className="min-w-0"><Link href={`/app/leads/${v.leadId}`} className="block truncate font-medium hover:underline">{v.lead.name}</Link><span className="text-xs text-muted">{dateTime(v.scheduledAt, loc, org.timezone)}</span></span>
                    <span className="flex shrink-0 flex-col items-end gap-1"><Badge tone={v.status === "completed" ? "green" : v.status === "no_show" ? "red" : "gray"}>{label(t, "visitStatus", v.status)}</Badge>{v.rating && <Rating value={v.rating} />}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <AiCopy propertyId={p.id} ready={ai} />
          <Negotiation propertyId={p.id} currency={org.currency} ready={ai} />
          <Card title={t("props.share")}>
            <CopyField value={appUrl(`/p/${org.slug}/${p.id}`)} label={t("props.shareLink")} />
            <div className="mt-3"><CopyField value={`<script src="${appUrl("/widget.js")}" data-agency="${org.slug}" data-property="${p.id}" async></script>`} label={t("props.shareWidget")} /></div>
          </Card>
        </div>
      </div>
    </>
  );
}
