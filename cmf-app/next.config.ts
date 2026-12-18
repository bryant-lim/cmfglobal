import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Membership applications upload a photo (5 MB) and an income document (10 MB).
  // pdfkit reads its own data files from disk, so it must not be bundled.
  serverExternalPackages: ["pdfkit"],
  experimental: { serverActions: { bodySizeLimit: "16mb" } },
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
