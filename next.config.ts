import type { NextConfig } from "next";

const dev = process.env.NODE_ENV === "development";

const connect = [
  "'self'",
  "https://api.anthropic.com",
  "https://api.openai.com",
  "https://generativelanguage.googleapis.com",
];
const database = process.env.NEXT_PUBLIC_SUPABASE_URL;
if (database) connect.push(new URL(database).origin);
if (dev) connect.push("ws:");

/** Pages may only talk to TaleLeaf, its database and the AI services, so nothing else can be sent a key or book. */
const POLICY = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data:",
  `connect-src ${connect.join(" ")}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
  headers: async () => [{ source: "/:path*", headers: [{ key: "Content-Security-Policy", value: POLICY }] }],
};

export default nextConfig;
