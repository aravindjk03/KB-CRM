import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Every CRM screen is per-user, real-time data, so pages render dynamically on request.
  serverExternalPackages: ["@prisma/client", "twilio"],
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
