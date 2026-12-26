import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { LeadCaptureForm } from "@/components/public-forms";
import { AgencyMark, PublicFooter } from "@/components/public-header";
import { getT } from "@/i18n/server";
import { LanguageSwitcher } from "@/i18n/client";
import { brandStyle } from "@/lib/brand";

type P = { params: Promise<{ slug: string }>; searchParams: Promise<{ embed?: string; source?: string }> };

const load = cache((slug: string) => db.organization.findUnique({ where: { slug } }));

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const org = await load((await params).slug);
  return org ? { title: { absolute: org.name } } : {};
}

export default async function HostedForm({ params, searchParams }: P) {
  const { slug } = await params;
  const { t } = await getT();
  const sp = await searchParams;
  const org = await load(slug);
  if (!org) notFound();
  return (
    <div className="flex min-h-screen flex-col" style={brandStyle(org.brandColor)}>
      <main className="flex flex-1 items-center justify-center p-4">
        <div className="card w-full max-w-md p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3"><AgencyMark org={org} /><h1 className="min-w-0 text-lg font-semibold tracking-tight break-words">{org.name}</h1></div>
            <LanguageSwitcher />
          </div>
          <p className="mt-4 mb-5 text-sm text-muted">{t("pub.formSub")}</p>
          <LeadCaptureForm slug={slug} source={sp.source?.slice(0, 40) || "form"} />
        </div>
      </main>
      {!sp.embed && <PublicFooter org={org} />}
    </div>
  );
}
