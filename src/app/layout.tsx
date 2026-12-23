import type { Metadata } from "next";
import "./globals.css";
import { getLang } from "@/i18n/server";
import { I18nProvider } from "@/i18n/client";

export const metadata: Metadata = {
  title: { default: "PropPulse — AI CRM for real-estate agencies", template: "%s · PropPulse" },
  description: "Capture every lead, call them in 60 seconds with an AI agent, follow up on WhatsApp automatically, and close more property deals. English, Hindi and Tamil.",
};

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
