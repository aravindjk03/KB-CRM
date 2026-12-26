import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { COMPANY, PRODUCT } from "@/lib/company";

export const alt = `${PRODUCT.name}, a product of ${COMPANY.name}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Card shown when a link is shared. Font and logo come from disk, so nothing is fetched from the network. */
export default async function OpengraphImage() {
  const [font, mark] = await Promise.all([
    readFile(join(process.cwd(), "src/assets/space-grotesk-600.ttf")),
    readFile(join(process.cwd(), "public/brand/kineticbay-mark.png"), "base64"),
  ]);
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "#0b0d10", color: "#fff", padding: "64px 72px", fontFamily: "Space Grotesk" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <svg width="64" height="64" viewBox="0 0 32 32" fill="none">
            <rect width="32" height="32" rx="6" fill="#c2410c" />
            <path d="M6 20h4.5l3-10 5 14 3-9 1.5 5H26" stroke="#fff" strokeWidth="2.4" strokeLinecap="square" />
          </svg>
          <div style={{ fontSize: 40 }}>{PRODUCT.name}</div>
        </div>
        <div style={{ display: "flex", fontSize: 76, lineHeight: 1.08, letterSpacing: "-0.025em", maxWidth: 980 }}>From first enquiry to registration, in one system.</div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderTop: "1px solid #2b3038", paddingTop: 32, fontSize: 26, color: "#b4bac3" }}>
          <div style={{ display: "flex" }}>CRM for real-estate agencies</div>
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`data:image/png;base64,${mark}`} width={36} height={36} alt="" />
            A product of {COMPANY.name}
          </div>
        </div>
      </div>
    ),
    { ...size, fonts: [{ name: "Space Grotesk", data: font, weight: 600 }] },
  );
}
