import type { MetadataRoute } from "next";
import { COMPANY, PRODUCT } from "@/lib/company";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/app",
    name: `${PRODUCT.name} by ${COMPANY.name}`,
    short_name: PRODUCT.name,
    description: "CRM for real-estate agencies.",
    start_url: "/app",
    display: "standalone",
    background_color: "#0b0d10",
    theme_color: "#0b0d10",
    icons: [
      { src: "/brand/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/brand/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/brand/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
