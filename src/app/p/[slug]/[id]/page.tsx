import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { db } from "@/lib/db";
import { money } from "@/lib/format";
import { LeadCaptureForm, EmiCalculator } from "@/components/public-forms";
import { getT } from "@/i18n/server";
import { PublicHeader } from "@/components/public-header";
import { FileText, Landmark, Map as MapIcon, MapPin, Video } from "lucide-react";
import { brandStyle } from "@/lib/brand";

type P = { params: Promise<{ slug: string; id: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { id } = await params;
  const p = await db.property.findUnique({ where: { id } });
  return p ? { title: `${p.title} — ${p.locality}, ${p.city}`, openGraph: { images: p.images.slice(0, 1) } } : {};
}

export default async function PublicProperty({ params }: P) {
  const { slug, id } = await params;
  const { t } = await getT();
  const org = await db.organization.findUnique({ where: { slug } });
  if (!org) notFound();
  const p = await db.property.findFirst({ where: { id, organizationId: org.id, status: { not: "DRAFT" } } });
  if (!p) notFound();
  await db.property.update({ where: { id: p.id }, data: { views: { increment: 1 } } });
  return (
    <div className="min-h-screen" style={brandStyle(org.brandColor)}>
      <PublicHeader org={org} nav={<Link href={`/p/${slug}`} className="text-sm font-medium text-brand hover:text-brand-strong">{t("pub.allListings")} →</Link>} />
      <main className="mx-auto grid max-w-6xl gap-8 px-4 py-8 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {p.images.length > 0 && (
            <div className="grid gap-2 sm:grid-cols-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {p.images.slice(0, 4).map((src, i) => <img key={src} src={src} alt="" className={`w-full rounded-xl object-cover ${i === 0 ? "h-72 sm:col-span-2" : "h-40"}`} />)}
            </div>
          )}
          <div>
            <h1 className="text-3xl font-semibold">{p.title}</h1>
            <p className="mt-1 flex items-center gap-1 text-muted"><MapPin className="h-4 w-4" />{p.locality}, {p.city}</p>
            <p className="mt-3 text-2xl font-bold text-brand">{money(p.price, org.currency)}{p.listingType === "RENT" && <span className="text-base font-normal text-muted">{t("props.perMonth")}</span>}</p>
            {p.status !== "AVAILABLE" && <p className="mt-2 font-medium text-amber-700 dark:text-amber-300">{t("pub.unavailable", { s: p.status.toLowerCase().replace("_", " ") })}</p>}
          </div>
          <div className="card grid grid-cols-2 gap-4 p-5 text-sm sm:grid-cols-4">
            <div><div className="text-muted">{t("pub.type")}</div><div className="font-medium capitalize">{p.propertyType}</div></div>
            <div><div className="text-muted">{t("pub.bedrooms")}</div><div className="font-medium">{p.bedrooms ?? "—"}</div></div>
            <div><div className="text-muted">{t("pub.bathrooms")}</div><div className="font-medium">{p.bathrooms ?? "—"}</div></div>
            <div><div className="text-muted">{t("pub.areaSqft")}</div><div className="font-medium">{p.areaSqft ? `${p.areaSqft} sqft` : "—"}</div></div>
          </div>
          {p.description && <p className="whitespace-pre-line leading-relaxed">{p.description}</p>}
          {p.amenities.length > 0 && <div><h2 className="mb-2 font-semibold">{t("pub.amenities")}</h2><div className="flex flex-wrap gap-2">{p.amenities.map((a) => <span key={a} className="rounded-full bg-card px-3 py-1 text-sm ring-1 ring-border">{a}</span>)}</div></div>}
          <div className="flex flex-wrap gap-2">
            {p.tourUrl && <a className="btn-secondary" href={p.tourUrl} target="_blank" rel="noreferrer"><Video className="h-4 w-4" />{t("pub.tour")}</a>}
            {p.brochureUrl && <a className="btn-secondary" href={p.brochureUrl} target="_blank" rel="noreferrer"><FileText className="h-4 w-4" />{t("pub.brochure")}</a>}
            {p.latitude && p.longitude && <a className="btn-secondary" href={`https://maps.google.com/?q=${p.latitude},${p.longitude}`} target="_blank" rel="noreferrer"><MapIcon className="h-4 w-4" />{t("pub.map")}</a>}
          </div>
          {p.listingType === "SALE" && (
            <section className="card p-5"><h2 className="mb-3 flex items-center gap-2 font-semibold"><Landmark className="h-4 w-4 text-brand" />{t("pub.emiTitle")}</h2><EmiCalculator price={p.price} currency={org.currency} /></section>
          )}
        </div>
        <aside className="card h-fit p-5 lg:sticky lg:top-6">
          <h2 className="mb-1 font-semibold">{t("pub.interested")}</h2>
          <p className="mb-4 text-sm text-muted">{t("pub.interestedSub")}</p>
          <LeadCaptureForm slug={slug} propertyId={p.id} source="website:property" compact cta={t("pub.bookCta")} />
        </aside>
      </main>
      <footer className="border-t border-border py-6 text-center text-xs text-muted"><Link href={`/privacy/${org.slug}`} className="hover:text-brand">{t("pubPrivacy.link")}</Link></footer>
    </div>
  );
}
