import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { money } from "@/lib/format";
import { LeadCaptureForm } from "@/components/public-forms";

export default async function Listings({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ type?: string; city?: string }> }) {
  const { slug } = await params;
  const sp = await searchParams;
  const org = await db.organization.findUnique({ where: { slug } });
  if (!org) notFound();
  const props = await db.property.findMany({
    where: { organizationId: org.id, status: "AVAILABLE", ...(sp.type ? { listingType: sp.type === "rent" ? "RENT" : "SALE" } : {}) },
    orderBy: { updatedAt: "desc" },
  });
  return (
    <div className="min-h-screen" style={{ ["--brand" as string]: org.brandColor }}>
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
          <div className="text-lg font-semibold">{org.name}</div>
          <nav className="flex gap-2 text-sm"><Link href={`?`} className="btn-ghost">All</Link><Link href={`?type=sale`} className="btn-ghost">Buy</Link><Link href={`?type=rent`} className="btn-ghost">Rent</Link></nav>
        </div>
      </header>
      <main className="mx-auto grid max-w-6xl gap-8 px-4 py-8 lg:grid-cols-3">
        <div className="grid gap-4 sm:grid-cols-2 lg:col-span-2">
          {props.length === 0 && <p className="text-muted">No listings right now — tell us what you need and we’ll find it.</p>}
          {props.map((p) => (
            <Link key={p.id} href={`/p/${slug}/${p.id}`} className="card overflow-hidden hover:border-brand/50">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {p.images[0] ? <img src={p.images[0]} alt="" className="h-44 w-full object-cover" /> : <div className="flex h-44 items-center justify-center bg-background text-4xl">🏠</div>}
              <div className="p-4">
                <h2 className="font-medium">{p.title}</h2>
                <p className="text-sm text-muted">{p.locality}, {p.city}</p>
                <p className="mt-2 font-semibold">{money(p.price, org.currency)}{p.listingType === "RENT" ? "/month" : ""}</p>
                <p className="text-xs text-muted">{[p.bedrooms && `${p.bedrooms} bed`, p.areaSqft && `${p.areaSqft} sqft`, p.propertyType].filter(Boolean).join(" · ")}</p>
              </div>
            </Link>
          ))}
        </div>
        <aside className="card h-fit p-5 lg:sticky lg:top-6">
          <h2 className="mb-1 font-semibold">Can’t find the right one?</h2>
          <p className="mb-4 text-sm text-muted">Tell us what you need — we’ll shortlist homes for you within minutes.</p>
          <LeadCaptureForm slug={slug} source="website:listings" />
        </aside>
      </main>
    </div>
  );
}
