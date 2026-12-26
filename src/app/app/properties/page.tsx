import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader, Badge, Empty } from "@/components/ui";
import { label } from "@/components/labels";
import { money } from "@/lib/format";
import { PropertyForm } from "./property-form";
import { getT } from "@/i18n/server";

export const metadata = { title: "Properties" };

export default async function PropertiesPage() {
  const user = await requireUser();
  const { t } = await getT();
  const [props, owners] = await Promise.all([
    db.property.findMany({ where: { organizationId: user.organizationId }, orderBy: { createdAt: "desc" }, include: { _count: { select: { interests: true, visits: true } } } }),
    db.propertyOwner.findMany({ where: { organizationId: user.organizationId }, select: { id: true, name: true } }),
  ]);
  return (
    <>
      <PageHeader title={t("props.title")} subtitle={t("props.subtitle")} actions={<PropertyForm owners={owners} />} />
      {props.length === 0 ? <div className="card"><Empty>{t("props.empty")}</Empty></div> : (
        <div data-tour="properties-list" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {props.map((p) => (
            <Link key={p.id} href={`/app/properties/${p.id}`} className="card flex flex-col overflow-hidden hover:border-border-strong">
              {p.images[0] ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={p.images[0]} alt="" className="h-36 w-full border-b border-border object-cover" />
              ) : <div className="flex h-36 items-center justify-center border-b border-border bg-background text-xs text-muted">{t("props.noPhoto")}</div>}
              <div className="flex flex-1 flex-col p-4 text-sm">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="font-sans font-semibold">{p.title}</h2>
                  <Badge tone={p.status === "AVAILABLE" ? "green" : p.status === "ON_HOLD" ? "amber" : "gray"}>{label(t, "propStatus", p.status)}</Badge>
                </div>
                <p className="mt-0.5 text-muted">{p.locality}, {p.city}</p>
                <p className="mt-2 font-semibold tabular-nums">{money(p.price, user.organization.currency)}{p.listingType === "RENT" && <span className="font-normal text-muted">{t("props.perMonth")}</span>}
                  {p.previousPrice && p.previousPrice > p.price && <span className="ml-2 text-xs font-normal text-muted">{t("props.priceDrop")}</span>}
                </p>
                <p className="mt-1 text-xs text-muted">{[label(t, "propType", p.propertyType), p.bedrooms && t("leads.bhk", { n: p.bedrooms }), p.areaSqft && t("props.sqft", { n: p.areaSqft.toLocaleString("en-IN") })].filter(Boolean).join(" · ")}</p>
                <dl className="mt-auto grid grid-cols-3 gap-2 pt-3 text-xs text-muted [&_dd]:font-semibold [&_dd]:text-foreground [&_dd]:tabular-nums">
                  <div><dt className="truncate">{t("props.colViews")}</dt><dd>{p.views}</dd></div>
                  <div><dt className="truncate">{t("nav.leads")}</dt><dd>{p._count.interests}</dd></div>
                  <div><dt className="truncate">{t("insights.colVisits")}</dt><dd>{p._count.visits}</dd></div>
                </dl>
              </div>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
