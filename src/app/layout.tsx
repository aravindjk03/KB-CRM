import type { Metadata, Viewport } from "next";
import "./globals.css";
import { getLang, getT } from "@/i18n/server";
import { I18nProvider } from "@/i18n/client";
import { COMPANY, PRODUCT } from "@/lib/company";
import { siteBase } from "@/lib/seo";

export const viewport: Viewport = { themeColor: "#0b0d10" };

/** A function, not a constant: the address of the site (APP_URL) is only known at run time. */
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return {
    metadataBase: siteBase(),
    title: { default: t("meta.homeTitle"), template: `%s | ${PRODUCT.name}` },
    description: t("meta.homeDesc"),
    applicationName: PRODUCT.name,
    creator: COMPANY.name,
    publisher: COMPANY.name,
    formatDetection: { telephone: false },
  };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const lang = await getLang();
  return (
    <html lang={lang} className="h-full antialiased">
      <body className="flex min-h-full flex-col">
        <I18nProvider lang={lang}>{children}</I18nProvider>
      </body>
    </html>
  );
}
