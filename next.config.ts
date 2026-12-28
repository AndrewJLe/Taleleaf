import type { NextConfig } from "next";

const dev = process.env.NODE_ENV === "development";

/** Pages may only talk to TaleLeaf and the AI services, so nothing else can be sent a reader's key or books. */
const POLICY = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data:",
  `connect-src 'self' https://api.anthropic.com https://api.openai.com https://generativelanguage.googleapis.com${dev ? " ws:" : ""}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
  headers: async () => [{ source: "/:path*", headers: [{ key: "Content-Security-Policy", value: POLICY }] }],
};

export default nextConfig;
