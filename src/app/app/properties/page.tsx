import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader, Badge, Empty } from "@/components/ui";
import { money } from "@/lib/format";
import { PropertyForm } from "./property-form";
import { getT } from "@/i18n/server";
import { Building2, TrendingDown } from "lucide-react";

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
      {props.length === 0 ? <Empty>{t("props.empty")}</Empty> : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {props.map((p) => (
            <Link key={p.id} href={`/app/properties/${p.id}`} className="card overflow-hidden transition hover:border-brand/50">
              {p.images[0] ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={p.images[0]} alt="" className="h-40 w-full object-cover" />
              ) : <div className="flex h-40 items-center justify-center bg-background"><Building2 className="h-10 w-10 text-muted/50" strokeWidth={1.2} /></div>}
              <div className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-medium">{p.title}</h3>
                  <Badge tone={p.status === "AVAILABLE" ? "green" : p.status === "SOLD" || p.status === "RENTED" ? "gray" : "amber"}>{p.status.toLowerCase().replace("_", " ")}</Badge>
                </div>
                <p className="mt-1 text-sm text-muted">{p.locality}, {p.city}</p>
                <p className="mt-2 font-semibold">{money(p.price, user.organization.currency)}{p.listingType === "RENT" && <span className="text-sm font-normal text-muted">{t("props.perMonth")}</span>}
                  {p.previousPrice && p.previousPrice > p.price && <span className="ml-2 inline-flex items-center gap-1 text-xs text-emerald-700 dark:text-emerald-300"><TrendingDown className="h-3 w-3" />{t("props.priceDrop")}</span>}
                </p>
                <p className="mt-2 text-xs text-muted">{[p.bedrooms && `${p.bedrooms} bed`, p.areaSqft && `${p.areaSqft} sqft`, p.propertyType].filter(Boolean).join(" · ")} · {t("props.views", { n: p.views })} · {t("props.leadsN", { n: p._count.interests })} · {t("props.visitsN", { n: p._count.visits })}</p>
              </div>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
