import type { NextConfig } from "next";

/** What pages may load and contact is set in src/proxy.ts. */
const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Hides the badge that shows while developing. Errors still appear.
  devIndicators: false,
  headers: async () => [
    {
      source: "/:path*",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      ],
    },
  ],
};

export default nextConfig;
