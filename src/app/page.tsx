import Link from "next/link";
import Image, { type StaticImageData } from "next/image";
import { Check, Plus } from "lucide-react";
import type { Metadata } from "next";
import { PLANS, billingEnabled } from "@/lib/billing";
import { COMPANY } from "@/lib/company";
import { fill } from "@/lib/format";
import { templateFor } from "@/lib/locale";
import { faqLd, organizationLd, pageMeta, softwareLd } from "@/lib/seo";
import { currentUser } from "@/lib/auth";
import { getT } from "@/i18n/server";
import type { Key } from "@/i18n";
import { JsonLd } from "@/components/json-ld";
import { MarketingFooter, MarketingHeader } from "@/components/marketing";
import dealsShot from "../../public/product/deals.webp";
import leadShot from "../../public/product/lead.webp";
import leadsShot from "../../public/product/leads.webp";
import listingShot from "../../public/product/listing.webp";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return pageMeta({ title: t("meta.homeTitle"), description: t("meta.homeDesc"), path: "/", absolute: true });
}

const WIDE = "mx-auto w-full max-w-[80rem] px-4 md:px-8";
const H2 = "text-3xl leading-[1.12] font-semibold tracking-tight text-balance md:text-[40px]";

const AREAS: { id: "a" | "b" | "c"; shot: StaticImageData; caption: Key }[] = [
  { id: "a", shot: leadShot, caption: "land.shotLead" },
  { id: "b", shot: listingShot, caption: "land.shotListing" },
  { id: "c", shot: dealsShot, caption: "land.shotDeals" },
];

const FAQ = [1, 2, 3, 4, 5, 6, 7] as const;

/** The built-in visit reminder in each language, filled with the sample listing. */
const REMINDER = [
  { lang: "en", label: "English", time: "11:00 am" },
  { lang: "hi", label: "हिन्दी", time: "11:00" },
  { lang: "ta", label: "தமிழ்", time: "11:00" },
].map((r) => ({
  ...r,
  text: fill(templateFor({ settings: {} }, { language: r.lang }, "visitReminder"), { property: "Skyline Residency 3BHK", time: r.time, address: "Velachery, Chennai" }),
}));

function Shot({ src, alt, sizes, priority }: { src: StaticImageData; alt: string; sizes: string; priority?: boolean }) {
  return <Image src={src} alt={alt} sizes={sizes} preload={priority} className="h-auto w-full rounded-lg border border-border" />;
}

export default async function Home() {
  const user = await currentUser();
  const { t, lang } = await getT();
  const billing = billingEnabled();
  const start = user ? { href: "/app", label: t("land.openCrm") } : { href: "/signup", label: t(billing ? "land.ctaTrial" : "land.ctaCreate") };
  const contact = `mailto:${COMPANY.email}?subject=PropPulse`;
  const faq = FAQ.map((n) => ({ q: t(`land.q${n}`), a: t(`land.q${n}a`) }));
  const price = (p: (typeof PLANS)[number]) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(p.priceMonthly.INR);

  return (
    <div className="light-only bg-card text-foreground">
      <JsonLd nodes={[organizationLd(), softwareLd(t("meta.homeDesc"), billing ? PLANS.map((p) => ({ name: p.name, price: p.priceMonthly.INR, currency: "INR" })) : []), faqLd(faq)]} />
      <MarketingHeader />
      <main id="main" className="[&_section]:scroll-mt-16">
        <section className="bg-navy text-white">
          <div className={`${WIDE} pt-14 md:pt-24`}>
            <h1 className={`font-semibold text-balance ${lang === "ta" ? "max-w-[22ch] text-3xl leading-snug tracking-tight sm:text-5xl sm:leading-tight" : "max-w-[17ch] text-[40px] leading-[1.05] tracking-[-0.03em] sm:text-6xl lg:text-7xl"}`}>{t("land.h1")}</h1>
            <div className="mt-8 grid items-end gap-8 xl:grid-cols-[minmax(0,1fr)_auto] xl:gap-16">
              <p className="max-w-[62ch] text-base leading-relaxed text-pretty text-white/75 md:text-lg">{t("land.sub")}</p>
              <div className="flex flex-col gap-3 sm:flex-row">
                <Link href={start.href} className="btn-primary px-5 py-3 text-base">{start.label}</Link>
                <a href={contact} className="btn border border-white/30 px-5 py-3 text-base text-white hover:border-white/60">{t("land.ctaTalk")}</a>
              </div>
            </div>
            <figure className="mt-12 md:mt-16">
              <div className="overflow-hidden rounded-t-lg border border-b-0 border-white/20">
                <Image src={leadsShot} alt={t("land.shotLeads")} sizes="(min-width: 1280px) 1216px, 100vw" preload className="h-auto w-full" />
              </div>
            </figure>
          </div>
        </section>

        <section className="border-b border-border">
          <dl className={`${WIDE} grid sm:grid-cols-2 lg:grid-cols-4`}>
            {([1, 2, 3, 4] as const).map((n) => (
              <div key={n} className="border-border py-6 not-last:border-b sm:pr-8 lg:not-last:mr-8 lg:not-last:border-r lg:not-last:border-b-0 lg:py-9">
                <dt className="text-sm font-semibold">{t(`land.fact${n}t`)}</dt>
                <dd className="mt-1.5 text-sm leading-relaxed text-muted">{t(`land.fact${n}d`)}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section id="how">
          <div className={`${WIDE} grid gap-10 py-20 md:py-28 lg:grid-cols-[5fr_7fr] lg:gap-20`}>
            <div className="lg:sticky lg:top-28 lg:self-start">
              <h2 className={H2}>{t("land.howTitle")}</h2>
              <p className="mt-5 max-w-md leading-relaxed text-muted">{t("land.howSub")}</p>
            </div>
            <ol className="border-t border-foreground">
              {([1, 2, 3, 4, 5] as const).map((n) => (
                <li key={n} className="grid gap-1 border-b border-border py-6 sm:grid-cols-[10rem_1fr] sm:gap-8">
                  <span className="text-sm leading-6 font-medium text-brand">{t(`land.how${n}w`)}</span>
                  <div>
                    <h3 className="font-semibold">{t(`land.how${n}t`)}</h3>
                    <p className="mt-1.5 text-[15px] leading-relaxed text-muted">{t(`land.how${n}d`)}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="product" className="border-t border-border bg-background">
          <div className={`${WIDE} py-20 md:py-28`}>
            <div className="grid gap-5 lg:grid-cols-2 lg:gap-20">
              <h2 className={H2}>{t("land.capTitle")}</h2>
              <p className="max-w-xl self-end leading-relaxed text-muted">{t("land.capSub")}</p>
            </div>
            {AREAS.map((a) => (
              <article key={a.id} className="mt-16 grid gap-8 border-t border-border-strong pt-8 lg:grid-cols-[5fr_8fr] lg:gap-16">
                <div>
                  <h3 className="font-display text-xl font-semibold tracking-tight">{t(`land.${a.id}`)}</h3>
                  <p className="mt-2 leading-relaxed text-muted">{t(`land.${a.id}d`)}</p>
                  <dl className="mt-6 space-y-4 text-sm">
                    {([1, 2, 3, 4] as const).map((n) => (
                      <div key={n}>
                        <dt className="font-semibold">{t(`land.${a.id}${n}t`)}</dt>
                        <dd className="mt-0.5 leading-relaxed text-muted">{t(`land.${a.id}${n}d`)}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
                <figure>
                  <Shot src={a.shot} alt={t(a.caption)} sizes="(min-width: 1024px) 720px, 100vw" />
                  <figcaption className="mt-3 text-xs text-muted">{t(a.caption)}</figcaption>
                </figure>
              </article>
            ))}
            <article className="mt-16 border-t border-border-strong pt-8">
              <h3 className="font-display text-xl font-semibold tracking-tight">{t("land.d")}</h3>
              <dl className="mt-6 grid gap-x-10 gap-y-6 text-sm sm:grid-cols-2 lg:grid-cols-4">
                {([1, 2, 3, 4] as const).map((n) => (
                  <div key={n}>
                    <dt className="font-semibold">{t(`land.d${n}t`)}</dt>
                    <dd className="mt-0.5 leading-relaxed text-muted">{t(`land.d${n}d`)}</dd>
                  </div>
                ))}
              </dl>
            </article>
          </div>
        </section>

        <section className="border-t border-border">
          <div className={`${WIDE} py-20 md:py-28`}>
            <div className="grid gap-5 lg:grid-cols-2 lg:gap-20">
              <h2 className={H2}>{t("land.langTitle")}</h2>
              <p className="max-w-xl self-end leading-relaxed text-muted">{t("land.langSub")}</p>
            </div>
            <figure className="mt-12">
              <div className="grid rounded-lg border border-border-strong md:grid-cols-3">
                {REMINDER.map((r) => (
                  <div key={r.lang} lang={r.lang} className="border-border p-6 not-last:border-b md:not-last:border-r md:not-last:border-b-0">
                    <div className="text-sm font-semibold">{r.label}</div>
                    <p className="mt-3 text-[15px] leading-relaxed text-muted">{r.text}</p>
                  </div>
                ))}
              </div>
              <figcaption className="mt-3 text-xs text-muted">{t("land.langCap")}</figcaption>
            </figure>
          </div>
        </section>

        <section id="deployment" className="border-t border-border bg-background">
          <div className={`${WIDE} py-20 md:py-28`}>
            <div className="grid gap-5 lg:grid-cols-2 lg:gap-20">
              <h2 className={H2}>{t("land.depTitle")}</h2>
              <p className="max-w-xl self-end leading-relaxed text-muted">{t("land.depSub")}</p>
            </div>
            <table className="mt-12 hidden w-full table-fixed border-t border-foreground text-left text-[15px] lg:table">
              <thead>
                <tr className="border-b border-border-strong">
                  <td className="w-[19%]" />
                  {([1, 2, 3] as const).map((n) => <th key={n} scope="col" className="py-4 pr-8 font-display text-lg font-semibold">{t(`land.o${n}t`)}</th>)}
                </tr>
              </thead>
              <tbody>
                {(["a", "b", "c", "p"] as const).map((row, i) => (
                  <tr key={row} className="border-b border-border align-top">
                    <th scope="row" className="py-5 pr-8 text-sm font-semibold">{t(`land.depR${(i + 1) as 1 | 2 | 3 | 4}`)}</th>
                    {([1, 2, 3] as const).map((n) => <td key={n} className="py-5 pr-8 leading-relaxed text-muted">{t(`land.o${n}${row}`)}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="mt-10 grid gap-10 md:grid-cols-3 md:gap-8 lg:hidden">
              {([1, 2, 3] as const).map((n) => (
                <div key={n} className="border-t border-foreground pt-4">
                  <h3 className="font-display text-lg font-semibold">{t(`land.o${n}t`)}</h3>
                  <dl className="mt-3 space-y-3 text-sm">
                    {(["a", "b", "c", "p"] as const).map((row, i) => (
                      <div key={row}><dt className="font-semibold">{t(`land.depR${(i + 1) as 1 | 2 | 3 | 4}`)}</dt><dd className="mt-0.5 leading-relaxed text-muted">{t(`land.o${n}${row}`)}</dd></div>
                    ))}
                  </dl>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="security" className="bg-navy text-white">
          <div className={`${WIDE} grid gap-12 py-20 md:py-28 lg:grid-cols-[5fr_7fr] lg:gap-20`}>
            <div>
              <h2 className={H2}>{t("land.secTitle")}</h2>
              <p className="mt-5 max-w-md leading-relaxed text-white/75">{t("land.secSub")}</p>
              <p className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-sm">
                <Link href="/security" className="py-1 underline decoration-white/40 underline-offset-4 hover:decoration-white">{t("land.secMore")}</Link>
                <Link href="/legal/data-processing" className="py-1 underline decoration-white/40 underline-offset-4 hover:decoration-white">{t("legal.dpa")}</Link>
              </p>
            </div>
            <dl className="grid gap-x-10 sm:grid-cols-2">
              {([1, 2, 3, 4, 5, 6] as const).map((n) => (
                <div key={n} className="border-t border-white/20 py-5">
                  <dt className="font-semibold">{t(`land.sec${n}t`)}</dt>
                  <dd className="mt-1.5 text-sm leading-relaxed text-white/70">{t(`land.sec${n}d`)}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {billing && (
          <section id="pricing">
            <div className={`${WIDE} py-20 md:py-28`}>
              <div className="grid gap-5 lg:grid-cols-2 lg:gap-20">
                <h2 className={H2}>{t("land.pricingTitle")}</h2>
                <p className="max-w-xl self-end leading-relaxed text-muted">{t("land.pricingSub")}</p>
              </div>
              <div className="mt-12 grid rounded-lg border border-border-strong lg:grid-cols-3">
                {PLANS.map((p, i) => (
                  <div key={p.id} className="flex flex-col border-border-strong p-6 not-last:border-b md:p-8 lg:not-last:border-r lg:not-last:border-b-0">
                    <h3 className="font-display text-lg font-semibold">{p.name}</h3>
                    <p className="min-h-5 text-sm text-muted">{i === 1 && t("land.popular")}</p>
                    <p className="mt-4 flex flex-wrap items-baseline gap-x-2"><span className="font-display text-4xl font-semibold tracking-tight tabular-nums">{price(p)}</span><span className="text-sm text-muted">{t("land.perMonth")}</span></p>
                    <ul className="mt-5 space-y-1 border-y border-border py-4 text-sm tabular-nums">
                      <li>{p.users >= 1000 ? t("land.pUnlimited") : t("land.pUsers", { n: p.users })}</li>
                      <li>{t("land.pLeads", { n: p.leadsPerMonth.toLocaleString("en-IN") })}</li>
                      <li>{t("land.pCalls", { n: p.aiCallsPerMonth.toLocaleString("en-IN") })}</li>
                    </ul>
                    <ul className="mt-5 flex-1 space-y-2 text-sm">
                      {p.features.map((f, n) => <li key={f} className="flex gap-2.5"><Check className="mt-0.5 h-4 w-4 shrink-0 text-muted" aria-hidden />{t(`land.plan.${p.id}.${n}` as Key)}</li>)}
                    </ul>
                    <Link href="/signup" className={`mt-8 ${i === 1 ? "btn-primary" : "btn-secondary"}`}>{t("land.ctaTrial")}</Link>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        <section id="faq" className="border-t border-border">
          <div className={`${WIDE} grid gap-10 py-20 md:py-28 lg:grid-cols-[5fr_7fr] lg:gap-20`}>
            <h2 className={H2}>{t("land.faqTitle")}</h2>
            <div className="border-t border-foreground">
              {faq.map((f) => (
                <details key={f.q} className="group border-b border-border">
                  <summary className="flex cursor-pointer list-none items-start justify-between gap-6 py-5 font-semibold [&::-webkit-details-marker]:hidden">
                    {f.q}
                    <Plus className="mt-0.5 h-5 w-5 shrink-0 text-muted transition group-open:rotate-45" aria-hidden />
                  </summary>
                  <p className="max-w-[65ch] pb-6 text-[15px] leading-relaxed text-muted">{f.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="bg-navy text-white">
          <div className={`${WIDE} flex flex-col gap-8 py-16 md:py-20 lg:flex-row lg:items-end lg:justify-between`}>
            <h2 className={`${H2} max-w-2xl`}>{t("land.finalTitle")}</h2>
            <div className="flex flex-col gap-3 sm:flex-row">
              <Link href={start.href} className="btn-primary px-5 py-3 text-base">{start.label}</Link>
              <a href={contact} className="btn border border-white/30 px-5 py-3 text-base text-white hover:border-white/60">{t("land.ctaTalk")}</a>
            </div>
          </div>
        </section>
      </main>
      <MarketingFooter />
    </div>
  );
}
