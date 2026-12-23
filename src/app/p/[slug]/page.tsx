import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { money } from "@/lib/format";
import { LeadCaptureForm } from "@/components/public-forms";
import { getT } from "@/i18n/server";
import { PublicHeader } from "@/components/public-header";
import { BedDouble, Building2, MapPin, Ruler } from "lucide-react";
import { brandStyle } from "@/lib/brand";

export default async function Listings({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ type?: string; city?: string }> }) {
  const { slug } = await params;
  const { t } = await getT();
  const sp = await searchParams;
  const org = await db.organization.findUnique({ where: { slug } });
  if (!org) notFound();
  const props = await db.property.findMany({
    where: { organizationId: org.id, status: "AVAILABLE", ...(sp.type ? { listingType: sp.type === "rent" ? "RENT" : "SALE" } : {}) },
    orderBy: { updatedAt: "desc" },
  });
  return (
    <div className="min-h-screen" style={brandStyle(org.brandColor)}>
      <PublicHeader
        org={org}
        nav={
          <nav className="flex gap-1 text-sm">
            {[["", t("common.all")], ["sale", t("pub.buy")], ["rent", t("pub.rent")]].map(([v, label]) => (
              <Link key={v} href={v ? `?type=${v}` : "?"} className={`rounded-lg px-3 py-1.5 transition-colors ${(sp.type ?? "") === v ? "bg-brand-soft font-semibold text-brand-strong dark:text-brand" : "text-muted hover:bg-background hover:text-foreground"}`}>{label}</Link>
            ))}
          </nav>
        }
      />
      <section className="border-b border-border bg-gradient-to-br from-brand-soft via-card to-brand-tint">
        <div className="mx-auto max-w-6xl px-4 py-10">
          <div className="eyebrow !text-brand">{org.name}</div>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight">{t("pub.allListings")}</h1>
          <p className="mt-2 text-muted">{t("pub.cantFindSub")}</p>
        </div>
      </section>
      <main className="mx-auto grid max-w-6xl gap-8 px-4 py-8 lg:grid-cols-3">
        <div className="grid gap-4 sm:grid-cols-2 lg:col-span-2">
          {props.length === 0 && <p className="text-muted">{t("pub.noListings")}</p>}
          {props.map((p) => (
            <Link key={p.id} href={`/p/${slug}/${p.id}`} className="card overflow-hidden hover:border-brand/50">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {p.images[0] ? <img src={p.images[0]} alt="" className="h-48 w-full object-cover" /> : <div className="flex h-48 items-center justify-center bg-background"><Building2 className="h-10 w-10 text-muted/50" /></div>}
              <div className="p-4">
                <h2 className="font-semibold">{p.title}</h2>
                <p className="mt-0.5 flex items-center gap-1 text-sm text-muted"><MapPin className="h-3.5 w-3.5" />{p.locality}, {p.city}</p>
                <p className="mt-3 text-lg font-semibold text-brand">{money(p.price, org.currency)}<span className="text-sm font-normal text-muted">{p.listingType === "RENT" ? t("props.perMonth") : ""}</span></p>
                <div className="mt-3 flex gap-4 border-t border-border pt-3 text-xs text-muted">
                  {p.bedrooms ? <span className="flex items-center gap-1"><BedDouble className="h-3.5 w-3.5" />{p.bedrooms}</span> : null}
                  {p.areaSqft ? <span className="flex items-center gap-1"><Ruler className="h-3.5 w-3.5" />{p.areaSqft} sqft</span> : null}
                  <span className="capitalize">{p.propertyType}</span>
                </div>
              </div>
            </Link>
          ))}
        </div>
        <aside className="card h-fit p-5 lg:sticky lg:top-6">
          <h2 className="mb-1 font-semibold">{t("pub.cantFind")}</h2>
          <p className="mb-4 text-sm text-muted">{t("pub.cantFindSub")}</p>
          <LeadCaptureForm slug={slug} source="website:listings" />
        </aside>
      </main>
      <footer className="border-t border-border py-6 text-center text-xs text-muted"><Link href={`/privacy/${org.slug}`} className="hover:text-brand">{t("pubPrivacy.link")}</Link></footer>
    </div>
  );
}
