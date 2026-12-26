import type { Metadata } from "next";
import Link from "next/link";
import { COMPANY } from "@/lib/company";
import { breadcrumbLd, pageMeta } from "@/lib/seo";
import { getT } from "@/i18n/server";
import type { Key } from "@/i18n";
import { JsonLd } from "@/components/json-ld";
import { MarketingFooter, MarketingHeader } from "@/components/marketing";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return pageMeta({ title: t("land.security"), description: t("meta.securityDesc"), path: "/security" });
}

/** Every statement here describes something in the code; see SECURITY.md. Do not add certifications the company does not hold. */
const GROUPS: { title: Key; items: Key[] }[] = [
  { title: "land.sec1t", items: ["sec.a1", "sec.a2", "sec.a3", "sec.a4"] },
  { title: "land.sec2t", items: ["sec.b1", "sec.b2"] },
  { title: "land.sec3t", items: ["sec.c1", "sec.c2", "sec.c3"] },
  { title: "sec.abuse", items: ["sec.d1", "sec.d2", "sec.d3"] },
  { title: "land.sec4t", items: ["sec.e1", "sec.e2"] },
  { title: "land.sec5t", items: ["sec.f1", "sec.f2", "sec.f3"] },
  { title: "land.sec6t", items: ["sec.g1", "sec.g2"] },
];

export default async function SecurityPage() {
  const { t } = await getT();
  return (
    <div className="flex min-h-screen flex-col bg-card">
      <JsonLd nodes={[breadcrumbLd([{ name: "PropPulse", path: "/" }, { name: t("land.security"), path: "/security" }])]} />
      <MarketingHeader />
      <main id="main" className="flex-1">
        <div className="bg-navy text-white">
          <div className="mx-auto w-full max-w-[80rem] px-4 pt-14 pb-16 md:px-8 md:pt-20 md:pb-20">
            <h1 className="max-w-3xl text-4xl leading-tight font-semibold tracking-tight text-balance break-words md:text-5xl">{t("land.secTitle")}</h1>
            <p className="mt-5 max-w-2xl text-lg leading-relaxed text-white/75">{t("land.secSub")}</p>
          </div>
        </div>
        <div className="mx-auto w-full max-w-[80rem] px-4 py-12 md:px-8 md:py-16">
          {GROUPS.map((g) => (
            <section key={g.title} className="grid gap-4 border-b border-border py-8 first:pt-0 md:grid-cols-[4fr_8fr] md:gap-12">
              <h2 className="text-xl font-semibold tracking-tight">{t(g.title)}</h2>
              <ul className="max-w-[68ch] space-y-3 leading-relaxed text-muted">{g.items.map((k) => <li key={k}>{t(k)}</li>)}</ul>
            </section>
          ))}
          <section className="grid gap-4 py-8 md:grid-cols-[4fr_8fr] md:gap-12">
            <h2 className="text-xl font-semibold tracking-tight">{t("sec.scope")}</h2>
            <div className="max-w-[68ch] space-y-4 leading-relaxed text-muted">
              <p>{t("sec.scopeText")}</p>
              <p>{t("sec.report")} <a href={`mailto:${COMPANY.email}?subject=Security`} className="font-medium text-brand underline underline-offset-4">{COMPANY.email}</a></p>
              <p className="flex flex-wrap gap-x-6 gap-y-2">
                {(["/legal/data-processing", "/legal/sub-processors", "/legal/privacy"] as const).map((href) => (
                  <Link key={href} href={href} className="py-1 font-medium text-brand underline-offset-4 hover:underline">{t(href === "/legal/privacy" ? "legal.privacy" : href === "/legal/sub-processors" ? "legal.subprocessors" : "legal.dpa")}</Link>
                ))}
              </p>
            </div>
          </section>
        </div>
      </main>
      <MarketingFooter />
    </div>
  );
}
