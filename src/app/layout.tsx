import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "PropPulse — AI CRM for real-estate agencies", template: "%s · PropPulse" },
  description: "Capture every lead, call them in 60 seconds with an AI agent, follow up on WhatsApp automatically, and close more property deals.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="flex min-h-full flex-col font-[system-ui,-apple-system,'Segoe_UI',Roboto,sans-serif]">{children}</body>
    </html>
  );
}
