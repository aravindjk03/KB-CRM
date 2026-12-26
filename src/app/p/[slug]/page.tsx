import Link from "next/link";
import { cache } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Building2 } from "lucide-react";
import { db } from "@/lib/db";
import { money } from "@/lib/format";
import { brandStyle } from "@/lib/brand";
import { agencyLd, agencyMeta, breadcrumbLd } from "@/lib/seo";
import { LeadCaptureForm } from "@/components/public-forms";
import { JsonLd } from "@/components/json-ld";
import { PublicFooter, PublicHeader } from "@/components/public-header";
import { label } from "@/components/labels";
import { getT } from "@/i18n/server";

type P = { params: Promise<{ slug: string }>; searchParams: Promise<{ type?: string }> };

const load = cache(async (slug: string) => {
  const org = await db.organization.findUnique({ where: { slug } });
  if (!org) return null;
  const listings = await db.property.findMany({ where: { organizationId: org.id, status: "AVAILABLE" }, orderBy: { updatedAt: "desc" } });
  return { org, listings };
});

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { slug } = await params;
  const { t } = await getT();
  const found = await load(slug);
  if (!found) return { robots: { index: false } };
  const { org, listings } = found;
  const meta = agencyMeta({ org: org.name, title: t("pub.allListings"), description: t("pub.listSub", { agency: org.name }), path: `/p/${slug}`, images: listings.flatMap((p) => p.images.slice(0, 1)).slice(0, 1) });
  return listings.length ? meta : { ...meta, robots: { index: false, follow: true } };
}

export default async function Listings({ params, searchParams }: P) {
  const { slug } = await params;
  const { t } = await getT();
  const { type = "" } = await searchParams;
  const found = await load(slug);
  if (!found) notFound();
  const { org } = found;
  const listings = found.listings.filter((p) => (type === "rent" ? p.listingType === "RENT" : type === "sale" ? p.listingType === "SALE" : true));
  return (
    <div className="flex min-h-screen flex-col" style={brandStyle(org.brandColor)}>
      <JsonLd nodes={[agencyLd(org), breadcrumbLd([{ name: org.name, path: `/p/${slug}` }])]} />
      <PublicHeader org={org} />
      <div className="mx-auto w-full max-w-6xl px-4 pt-10 md:px-6 md:pt-14">
        <h1 className="text-3xl font-semibold tracking-tight md:text-4xl">{t("pub.allListings")}</h1>
        <p className="mt-2 text-muted">{t("pub.listSub", { agency: org.name })}</p>
        <nav aria-label={t("pub.type")} className="mt-8 flex gap-6 border-b border-border text-sm">
          {[["", t("common.all")], ["sale", t("pub.buy")], ["rent", t("pub.rent")]].map(([v, label]) => (
            <Link key={v} href={v ? `?type=${v}` : `/p/${slug}`} aria-current={type === v ? "page" : undefined} className={`-mb-px border-b-2 px-1 py-2.5 ${type === v ? "border-brand font-semibold text-foreground" : "border-transparent text-muted hover:text-foreground"}`}>{label}</Link>
          ))}
        </nav>
      </div>
      <main className="mx-auto grid w-full max-w-6xl items-start gap-10 px-4 py-8 md:px-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <ul className="grid gap-x-6 gap-y-8 sm:grid-cols-2">
          {listings.length === 0 && <li className="text-muted sm:col-span-2">{t("pub.noListings")}</li>}
          {listings.map((p, i) => (
            <li key={p.id}>
              <Link href={`/p/${slug}/${p.id}`} className="group block rounded-lg">
                {p.images[0] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.images[0]} alt="" width={640} height={420} loading={i < 2 ? "eager" : "lazy"} className="aspect-[3/2] w-full rounded-lg border border-border object-cover" />
                ) : (
                  <span className="flex aspect-[3/2] items-center justify-center rounded-lg border border-border bg-card"><Building2 className="h-8 w-8 text-muted" strokeWidth={1.5} aria-hidden /></span>
                )}
                <p className="mt-3 text-lg font-semibold tabular-nums">{money(p.price, org.currency)}{p.listingType === "RENT" && <span className="text-sm font-normal text-muted">{t("props.perMonth")}</span>}</p>
                <h2 className="mt-0.5 font-sans font-medium underline-offset-4 group-hover:underline">{p.title}</h2>
                <p className="text-sm text-muted">{p.locality}, {p.city}</p>
                <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 border-t border-border pt-2 text-sm text-muted">
                  <span>{t(p.listingType === "RENT" ? "pub.forRent" : "pub.forSale")}</span>
                  <span className="capitalize">{label(t, "propType", p.propertyType)}</span>
                  {p.bedrooms ? <span>{t("pub.bhk", { n: p.bedrooms })}</span> : null}
                  {p.areaSqft ? <span>{t("pub.sqft", { n: p.areaSqft.toLocaleString("en-IN") })}</span> : null}
                </p>
              </Link>
            </li>
          ))}
        </ul>
        <aside className="card p-5 lg:sticky lg:top-6">
          <h2 className="font-semibold">{t("pub.cantFind")}</h2>
          <p className="mt-1 mb-4 text-sm text-muted">{t("pub.cantFindSub")}</p>
          <LeadCaptureForm slug={slug} source="website:listings" />
        </aside>
      </main>
      <PublicFooter org={org} />
    </div>
  );
}
