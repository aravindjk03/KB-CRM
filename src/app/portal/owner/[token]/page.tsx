import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { money } from "@/lib/format";
import { Rating } from "@/components/ui";
import { brandStyle } from "@/lib/brand";

export const metadata = { title: "Owner dashboard", robots: { index: false, follow: false } };

export default async function OwnerPortal({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const owner = await db.propertyOwner.findUnique({
    where: { portalToken: token },
    include: { organization: true, properties: { include: { _count: { select: { interests: true } }, visits: { orderBy: { scheduledAt: "desc" } } } } },
  });
  if (!owner) notFound();
  const org = owner.organization;
  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-8" style={brandStyle(org.brandColor)}>
      <h1 className="text-2xl font-semibold">Your listings with {org.name}</h1>
      <p className="text-sm text-muted">Live view for {owner.name}. Updated in real time.</p>
      <div className="mt-6 space-y-6">
        {owner.properties.map((p) => {
          const done = p.visits.filter((v) => v.status === "completed" || v.rating);
          const ratings = p.visits.filter((v) => v.rating).map((v) => v.rating!);
          return (
            <section key={p.id} className="card p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div><h2 className="font-semibold">{p.title}</h2><p className="text-sm text-muted">{p.locality}, {p.city} · {money(p.price, org.currency)}</p></div>
                <span className="rounded-full bg-background px-3 py-1 text-xs">{p.status.toLowerCase().replace("_", " ")}</span>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                <div><div className="text-muted">Online views</div><div className="text-xl font-semibold">{p.views}</div></div>
                <div><div className="text-muted">Interested buyers</div><div className="text-xl font-semibold">{p._count.interests}</div></div>
                <div><div className="text-muted">Site visits</div><div className="text-xl font-semibold">{p.visits.length}</div></div>
                <div><div className="text-muted">Avg visit rating</div><div className="text-xl font-semibold">{ratings.length ? (ratings.reduce((a, b) => a + b, 0) / ratings.length).toFixed(1) : "—"}</div></div>
              </div>
              {done.some((v) => v.feedback) && (
                <div className="mt-4"><div className="mb-1 text-xs font-medium text-muted">What visitors said</div>
                  <ul className="space-y-1 text-sm">{done.filter((v) => v.feedback).slice(0, 5).map((v) => <li key={v.id}>“{v.feedback}” {v.rating && <Rating value={v.rating} />}</li>)}</ul>
                </div>
              )}
            </section>
          );
        })}
        {owner.properties.length === 0 && <p className="text-muted">No listings linked yet.</p>}
      </div>
    </div>
  );
}
