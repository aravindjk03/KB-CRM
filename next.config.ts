import type { NextConfig } from "next";

const common = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=(self), payment=(), usb=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
];

/**
 * Pages that must stay out of search results: the CRM, sign-in, the hosted form (it duplicates the agency's
 * own site) and every link that carries a token or customer data.
 */
const NOINDEX = ["/app/:path*", "/api/:path*", "/login", "/f/:path*", "/portal/:path*", "/v/:path*", "/r/:path*", "/t/:path*", "/privacy/:path*"];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  devIndicators: false,
  serverExternalPackages: ["@prisma/client", "twilio"],
  async headers() {
    return [
      // Everything except the embeddable form: no framing (clickjacking protection)
      {
        source: "/((?!f/).*)",
        headers: [...common, { key: "X-Frame-Options", value: "DENY" }, { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'" }],
      },
      // Hosted lead form is meant to be iframed into agency websites
      {
        source: "/f/:path*",
        headers: [...common, { key: "Content-Security-Policy", value: "frame-ancestors *; base-uri 'self'; form-action 'self'; object-src 'none'" }],
      },
      ...NOINDEX.map((source) => ({ source, headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] })),
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
