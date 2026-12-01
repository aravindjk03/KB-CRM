import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader, Badge, Empty } from "@/components/ui";
import { money } from "@/lib/format";
import { PropertyForm } from "./property-form";

export const metadata = { title: "Properties" };

export default async function PropertiesPage() {
  const user = await requireUser();
  const [props, owners] = await Promise.all([
    db.property.findMany({ where: { organizationId: user.organizationId }, orderBy: { createdAt: "desc" }, include: { _count: { select: { interests: true, visits: true } } } }),
    db.propertyOwner.findMany({ where: { organizationId: user.organizationId }, select: { id: true, name: true } }),
  ]);
  return (
    <>
      <PageHeader title="Properties" subtitle="New listings and price drops are automatically sent to matching leads." actions={<PropertyForm owners={owners} />} />
      {props.length === 0 ? <Empty>No properties yet.</Empty> : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {props.map((p) => (
            <Link key={p.id} href={`/app/properties/${p.id}`} className="card overflow-hidden transition hover:border-brand/50">
              {p.images[0] ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={p.images[0]} alt="" className="h-40 w-full object-cover" />
              ) : <div className="flex h-40 items-center justify-center bg-background text-4xl">🏠</div>}
              <div className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-medium">{p.title}</h3>
                  <Badge tone={p.status === "AVAILABLE" ? "green" : p.status === "SOLD" || p.status === "RENTED" ? "gray" : "amber"}>{p.status.toLowerCase().replace("_", " ")}</Badge>
                </div>
                <p className="mt-1 text-sm text-muted">{p.locality}, {p.city}</p>
                <p className="mt-2 font-semibold">{money(p.price, user.organization.currency)}{p.listingType === "RENT" && <span className="text-sm font-normal text-muted">/month</span>}
                  {p.previousPrice && p.previousPrice > p.price && <span className="ml-2 text-xs text-emerald-600">↓ price drop</span>}
                </p>
                <p className="mt-2 text-xs text-muted">{[p.bedrooms && `${p.bedrooms} bed`, p.areaSqft && `${p.areaSqft} sqft`, p.propertyType].filter(Boolean).join(" · ")} · {p.views} views · {p._count.interests} leads · {p._count.visits} visits</p>
              </div>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
