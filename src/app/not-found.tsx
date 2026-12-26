import Link from "next/link";
import { getT } from "@/i18n/server";
import { ProductLockup } from "@/components/brand";
import { SiteFooter } from "@/components/site-footer";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t("errpage.nfTitle"), robots: { index: false } };
}

export default async function NotFound() {
  const { t } = await getT();
  return (
    <div className="flex min-h-screen flex-col">
      <header className="bg-navy text-white"><Link href="/" className="mx-auto block w-full max-w-[80rem] px-4 py-3.5 md:px-8"><ProductLockup tone="dark" endorsement={t("brand.productOf")} /></Link></header>
      <main className="mx-auto w-full max-w-[80rem] flex-1 px-4 py-20 md:px-8 md:py-28">
        <p className="text-sm text-muted">404</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight md:text-4xl">{t("errpage.nfTitle")}</h1>
        <p className="mt-3 text-muted">{t("errpage.nfText")}</p>
        <Link href="/" className="btn-primary mt-8">{t("errpage.home")}</Link>
      </main>
      <SiteFooter />
    </div>
  );
}
