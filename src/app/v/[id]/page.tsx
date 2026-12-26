import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { Feedback } from "./feedback";
import { brandStyle } from "@/lib/brand";
import { getT } from "@/i18n/server";
import { LanguageSwitcher } from "@/i18n/client";

export const metadata = { title: "Visit feedback", robots: { index: false, follow: false } };

export default async function VisitFeedback({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { t } = await getT();
  const v = await db.siteVisit.findUnique({ where: { id }, include: { property: true, organization: true } });
  if (!v) notFound();
  return (
    <main className="flex min-h-screen items-center justify-center p-4" style={brandStyle(v.organization.brandColor)}>
      <div className="card w-full max-w-md p-6">
        <div className="mb-3 flex items-start justify-between gap-3"><p className="text-sm font-medium text-muted">{v.organization.name}</p><LanguageSwitcher /></div>
        <h1 className="text-xl font-semibold">{t("fb.title")}</h1>
        {v.property && <p className="mt-1 text-sm text-muted">{v.property.title}, {v.property.locality}</p>}
        <div className="mt-5">{v.rating ? <p className="text-sm">{t("fb.already", { n: v.rating })}</p> : <Feedback id={id} />}</div>
      </div>
    </main>
  );
}
