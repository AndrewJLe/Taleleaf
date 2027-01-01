import type { NextConfig } from "next";

/** What pages may load and contact is set in src/proxy.ts. */
const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Lets a phone on the same home network open the app while developing. The live site ignores this.
  allowedDevOrigins: ["10.*.*.*", "192.168.*.*"],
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
    {
      // The narrator works apart from the page, and may only fetch its voices. It's never given a reader's key.
      source: "/narrator/:path*",
      headers: [
        {
          key: "Content-Security-Policy",
          value: [
            "default-src 'none'",
            "script-src 'self' 'wasm-unsafe-eval'",
            "connect-src 'self' https://huggingface.co https://*.huggingface.co https://*.hf.co",
          ].join("; "),
        },
      ],
    },
  ],
};

export default nextConfig;
