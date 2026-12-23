import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { LeadCaptureForm } from "@/components/public-forms";
import { getT } from "@/i18n/server";
import { LanguageSwitcher } from "@/i18n/client";
import { brandStyle } from "@/lib/brand";

export default async function HostedForm({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ embed?: string; source?: string }> }) {
  const { slug } = await params;
  const { t } = await getT();
  const sp = await searchParams;
  const org = await db.organization.findUnique({ where: { slug } });
  if (!org) notFound();
  return (
    <div className={`flex min-h-screen items-center justify-center p-4 ${sp.embed ? "bg-transparent" : ""}`} style={brandStyle(org.brandColor)}>
      <div className="card w-full max-w-md p-6">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {org.logoUrl && <img src={org.logoUrl} alt="" className="mb-3 h-10" />}
        <div className="flex items-start justify-between gap-3"><h1 className="text-xl font-semibold">{org.name}</h1><LanguageSwitcher /></div>
        <p className="mb-5 mt-1 text-sm text-muted">{t("pub.formSub")}</p>
        <LeadCaptureForm slug={slug} source={sp.source?.slice(0, 40) || "form"} />
      </div>
    </div>
  );
}
