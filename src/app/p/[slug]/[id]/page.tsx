import Link from "next/link";
import { cache } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { FileText, Map as MapIcon, Video } from "lucide-react";
import { db } from "@/lib/db";
import { money } from "@/lib/format";
import { brandStyle } from "@/lib/brand";
import { agencyMeta, breadcrumbLd, listingLd } from "@/lib/seo";
import { LeadCaptureForm, EmiCalculator } from "@/components/public-forms";
import { JsonLd } from "@/components/json-ld";
import { PublicFooter, PublicHeader } from "@/components/public-header";
import { label } from "@/components/labels";
import { getT } from "@/i18n/server";
import type { Key } from "@/i18n";

type P = { params: Promise<{ slug: string; id: string }> };

/** Drafts and other agencies' properties are never found, for the page and for its title alike. */
const load = cache(async (slug: string, id: string) => {
  const p = await db.property.findFirst({ where: { id, organization: { slug }, status: { not: "DRAFT" } }, include: { organization: true } });
  return p && { org: p.organization, p };
});

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { slug, id } = await params;
  const { t } = await getT();
  const found = await load(slug, id);
  if (!found) return { robots: { index: false } };
  const { org, p } = found;
  const facts = [
    `${t(p.listingType === "RENT" ? "pub.forRent" : "pub.forSale")}: ${p.title}`,
    `${p.locality}, ${p.city}`,
    p.bedrooms && t("pub.bhk", { n: p.bedrooms }),
    p.areaSqft && t("pub.sqft", { n: p.areaSqft.toLocaleString("en-IN") }),
    money(p.price, org.currency) + (p.listingType === "RENT" ? t("props.perMonth") : ""),
  ];
  const meta = agencyMeta({ org: org.name, title: `${p.title}, ${p.locality}`, description: `${facts.filter(Boolean).join(". ")}.`, path: `/p/${slug}/${id}`, images: p.images.slice(0, 1) });
  return p.status === "SOLD" || p.status === "RENTED" ? { ...meta, robots: { index: false, follow: true } } : meta;
}

export default async function PublicProperty({ params }: P) {
  const { slug, id } = await params;
  const { t } = await getT();
  const found = await load(slug, id);
  if (!found) notFound();
  const { org, p } = found;
  // Raw SQL so that a page view does not count as a change: updatedAt orders the listings and dates them for search engines
  await db.$executeRaw`UPDATE "Property" SET views = views + 1 WHERE id = ${p.id}`;
  const facts: [string, string | null][] = [
    [t("pub.type"), label(t, "propType", p.propertyType)],
    [t("pub.bedrooms"), p.bedrooms?.toString() ?? null],
    [t("pub.bathrooms"), p.bathrooms?.toString() ?? null],
    [t("pub.areaSqft"), p.areaSqft ? t("pub.sqft", { n: p.areaSqft.toLocaleString("en-IN") }) : null],
  ];
  const photos = p.images.slice(0, 5);
  return (
    <div className="flex min-h-screen flex-col" style={brandStyle(org.brandColor)}>
      <JsonLd nodes={[listingLd(org, p), breadcrumbLd([{ name: org.name, path: `/p/${slug}` }, { name: p.title, path: `/p/${slug}/${p.id}` }])]} />
      <PublicHeader org={org} />
      <main className="mx-auto w-full max-w-6xl px-4 py-6 md:px-6 md:py-8">
        <nav aria-label="Breadcrumb" className="text-sm text-muted">
          <ol className="flex flex-wrap gap-x-2">
            <li><Link href={`/p/${slug}`} className="underline-offset-4 hover:text-foreground hover:underline">{t("pub.allListings")}</Link></li>
            <li aria-hidden>/</li>
            <li aria-current="page" className="min-w-0 break-words text-foreground">{p.title}</li>
          </ol>
        </nav>
        {photos.length > 0 && (
          <div className={`mt-5 grid gap-2 ${photos.length > 1 ? "sm:grid-cols-4" : ""}`}>
            {photos.map((src, i) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={src} src={src} alt={t("pub.photo", { n: i + 1, title: p.title })} loading={i ? "lazy" : "eager"} className={`w-full rounded-lg border border-border object-cover ${i === 0 ? "aspect-[3/2] max-h-[30rem] sm:col-span-4" : "aspect-[3/2]"}`} />
            ))}
          </div>
        )}
        <div className="mt-8 grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="space-y-10">
            <div>
              <p className="text-sm text-muted">{t(p.listingType === "RENT" ? "pub.forRent" : "pub.forSale")}</p>
              <h1 className="mt-1 text-3xl font-semibold tracking-tight text-balance break-words md:text-4xl">{p.title}</h1>
              <p className="mt-1.5 text-muted">{p.locality}, {p.city}</p>
              <p className="mt-4 font-display text-3xl font-semibold tabular-nums">{money(p.price, org.currency)}{p.listingType === "RENT" && <span className="font-sans text-base font-normal text-muted">{t("props.perMonth")}</span>}</p>
              {p.status !== "AVAILABLE" && <p className="mt-3 font-medium text-amber-800 dark:text-amber-300">{t("pub.unavailable", { s: t(`pub.st.${p.status}` as Key) })}</p>}
              <dl className="mt-6 grid grid-cols-2 border-y border-border text-sm sm:flex sm:divide-x sm:divide-border">
                {facts.filter(([, v]) => v).map(([k, v]) => <div key={k} className="flex-1 py-4 sm:px-5 sm:first:pl-0"><dt className="text-muted">{k}</dt><dd className="mt-0.5 font-semibold capitalize">{v}</dd></div>)}
              </dl>
            </div>
            {p.description && <section><h2 className="text-lg font-semibold">{t("pub.about")}</h2><p className="mt-3 max-w-[68ch] leading-relaxed break-words whitespace-pre-line">{p.description}</p></section>}
            {p.amenities.length > 0 && (
              <section>
                <h2 className="text-lg font-semibold">{t("pub.amenities")}</h2>
                <ul className="mt-3 grid gap-x-8 text-sm sm:grid-cols-2">{p.amenities.map((a) => <li key={a} className="border-b border-border py-2.5">{a}</li>)}</ul>
              </section>
            )}
            {(p.tourUrl || p.brochureUrl || (p.latitude && p.longitude)) && (
              <div className="flex flex-wrap gap-2">
                {p.tourUrl && <a className="btn-secondary" href={p.tourUrl} target="_blank" rel="noreferrer"><Video className="h-4 w-4" aria-hidden />{t("pub.tour")}</a>}
                {p.brochureUrl && <a className="btn-secondary" href={p.brochureUrl} target="_blank" rel="noreferrer"><FileText className="h-4 w-4" aria-hidden />{t("pub.brochure")}</a>}
                {p.latitude && p.longitude && <a className="btn-secondary" href={`https://maps.google.com/?q=${p.latitude},${p.longitude}`} target="_blank" rel="noreferrer"><MapIcon className="h-4 w-4" aria-hidden />{t("pub.map")}</a>}
              </div>
            )}
            {p.listingType === "SALE" && <section className="card p-5 md:p-6"><h2 className="mb-4 text-lg font-semibold">{t("pub.emiTitle")}</h2><EmiCalculator price={p.price} currency={org.currency} /></section>}
          </div>
          <aside className="card p-5 lg:sticky lg:top-6">
            <h2 className="font-semibold">{t("pub.interested")}</h2>
            <p className="mt-1 mb-4 text-sm text-muted">{t("pub.interestedSub")}</p>
            <LeadCaptureForm slug={slug} propertyId={p.id} source="website:property" compact cta={t("pub.bookCta")} />
          </aside>
        </div>
      </main>
      <PublicFooter org={org} />
    </div>
  );
}
