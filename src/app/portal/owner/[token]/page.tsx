import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { money } from "@/lib/format";
import { Badge, Empty, Figures, Rating } from "@/components/ui";
import { label } from "@/components/labels";
import { brandStyle } from "@/lib/brand";
import { getT } from "@/i18n/server";
import { LanguageSwitcher } from "@/i18n/client";

export const metadata = { title: "Owner dashboard", robots: { index: false, follow: false } };

export default async function OwnerPortal({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const { t } = await getT();
  const owner = await db.propertyOwner.findUnique({
    where: { portalToken: token },
    include: { organization: true, properties: { include: { _count: { select: { interests: true } }, visits: { orderBy: { scheduledAt: "desc" } } } } },
  });
  if (!owner) notFound();
  const org = owner.organization;
  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-6 sm:py-10" style={brandStyle(org.brandColor)}>
      <div className="mb-6 flex flex-col-reverse items-start gap-4 sm:flex-row sm:justify-between">
        <div>
          <p className="text-sm font-medium text-muted">{org.name}</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">{t("portal.ownerTitle")}</h1>
          <p className="mt-1 text-sm text-muted">{t("portal.ownerSub", { name: owner.name })}</p>
        </div>
        <LanguageSwitcher />
      </div>
      <div className="space-y-4">
        {owner.properties.map((p) => {
          const ratings = p.visits.filter((v) => v.rating).map((v) => v.rating!);
          const comments = p.visits.filter((v) => v.feedback).slice(0, 5);
          return (
            <section key={p.id} className="card">
              <div className="flex items-start justify-between gap-3 p-4 text-sm">
                <div className="min-w-0"><h2 className="text-base font-semibold">{p.title}</h2><p className="text-muted">{p.locality}, {p.city} · {money(p.price, org.currency)}{p.listingType === "RENT" && t("props.perMonth")}</p></div>
                <Badge tone={p.status === "AVAILABLE" ? "green" : p.status === "ON_HOLD" ? "amber" : "gray"}>{label(t, "propStatus", p.status)}</Badge>
              </div>
              <Figures
                className="rounded-t-none! border-x-0! border-b-0!"
                items={[
                  { label: t("portal.views"), value: p.views },
                  { label: t("portal.interested"), value: p._count.interests },
                  { label: t("lead.visits"), value: p.visits.length },
                  { label: t("portal.rating"), value: ratings.length ? `${(ratings.reduce((a, b) => a + b, 0) / ratings.length).toFixed(1)}/5` : <span className="text-base font-normal text-muted">{t("portal.noRating")}</span> },
                ]}
              />
              {comments.length > 0 && (
                <div className="border-t border-border p-4">
                  <h3 className="mb-2 text-xs font-medium text-muted">{t("portal.comments")}</h3>
                  <ul className="space-y-2 text-sm">{comments.map((v) => <li key={v.id}>{v.feedback} {v.rating && <Rating value={v.rating} />}</li>)}</ul>
                </div>
              )}
            </section>
          );
        })}
        {owner.properties.length === 0 && <div className="card"><Empty>{t("portal.noListings", { agency: org.name })}</Empty></div>}
      </div>
    </main>
  );
}
