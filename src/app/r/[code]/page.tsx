import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { LeadCaptureForm } from "@/components/public-forms";
import { getT } from "@/i18n/server";
import { LanguageSwitcher } from "@/i18n/client";
import { brandStyle } from "@/lib/brand";

export const metadata = { robots: { index: false, follow: false } };

export default async function Referral({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const { t } = await getT();
  const lead = await db.lead.findUnique({ where: { referralCode: code }, include: { organization: true } });
  if (!lead) notFound();
  const org = lead.organization;
  return (
    <div className="flex min-h-screen items-center justify-center p-4" style={brandStyle(org.brandColor)}>
      <div className="card w-full max-w-md p-6">
        <div className="flex items-start justify-between gap-3"><p className="text-sm font-medium text-brand">{t("pub.invitedBy", { name: lead.name.split(" ")[0] })}</p><LanguageSwitcher /></div>
        <h1 className="mt-1 text-xl font-semibold">{org.name}</h1>
        <p className="mb-5 text-sm text-muted">{t("pub.referralSub", { name: lead.name.split(" ")[0] })}</p>
        <LeadCaptureForm slug={org.slug} referral={code} source="referral" />
      </div>
    </div>
  );
}
