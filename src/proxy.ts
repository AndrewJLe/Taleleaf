import { type NextRequest, NextResponse } from "next/server";

const dev = process.env.NODE_ENV === "development";
const database = process.env.NEXT_PUBLIC_SUPABASE_URL;

/**
 * What pages may do. Scripts only run if they carry a number that's new for every visit,
 * so nothing slipped into a page can run. Pages may only talk to TaleLeaf, its database,
 * the AI services and the dictionary, so nothing else can be sent a reader's key or books.
 */
const policy = (nonce: string) =>
  [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data:",
    [
      "connect-src 'self' https://api.anthropic.com https://api.openai.com https://generativelanguage.googleapis.com",
      "https://en.wiktionary.org",
      database && new URL(database).origin,
      dev && "ws:",
    ]
      .filter(Boolean)
      .join(" "),
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");

export function proxy(request: NextRequest) {
  const nonce = btoa(crypto.randomUUID());
  const headers = new Headers(request.headers);
  headers.set("x-nonce", nonce);
  // Next reads this one to mark its own scripts.
  headers.set("Content-Security-Policy", policy(nonce));
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", policy(nonce));
  return response;
}

export const config = { matcher: "/((?!_next/static|_next/image|samples/|narrator/|icon.svg|sw.js).*)" };
