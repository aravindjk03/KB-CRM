import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { getT } from "@/i18n/server";
import { PublicHeader } from "@/components/public-header";
import { PrivacyFlow } from "./flow";
import { SiteFooter } from "@/components/site-footer";
import { brandStyle } from "@/lib/brand";

export const metadata = { title: "Your data rights", robots: { index: false, follow: false } };

export default async function PrivacyPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const org = await db.organization.findUnique({ where: { slug }, select: { name: true, slug: true, logoUrl: true, brandColor: true } });
  if (!org) notFound();
  const { t } = await getT();
  return (
    <div className="flex min-h-screen flex-col bg-background" style={brandStyle(org.brandColor)}>
      <PublicHeader org={org} />
      <main className="mx-auto w-full max-w-lg flex-1 px-4 py-10">
        <h1 className="text-2xl font-semibold tracking-tight">{t("pubPrivacy.title")}</h1>
        <p className="mt-2 text-sm text-muted">{t("pubPrivacy.sub", { agency: org.name })}</p>
        <div className="card mt-6 p-6"><PrivacyFlow slug={slug} /></div>
        <section aria-labelledby="notice" className="mt-8 space-y-3 text-sm leading-relaxed text-muted">
          <h2 id="notice" className="text-base font-semibold text-foreground">{t("pubPrivacy.noticeTitle")}</h2>
          <p>{t("pubPrivacy.noticeWhat", { agency: org.name })}</p>
          <p>{t("pubPrivacy.noticeWhy")}</p>
          <p>{t("pubPrivacy.noticeStop", { agency: org.name })}</p>
          <p>{t("pubPrivacy.noticeOther", { agency: org.name })}</p>
          <p>{t("pubPrivacy.noticeProcessor", { agency: org.name })}</p>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
