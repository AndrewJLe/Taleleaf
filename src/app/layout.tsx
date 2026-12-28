import "@fontsource-variable/figtree";
import "@fontsource-variable/literata";
import "@fontsource-variable/literata/wght-italic.css";
import type { Metadata } from "next";
import { headers } from "next/headers";
import type { ReactNode } from "react";
import { AccountSettings } from "@/components/AccountSettings";
import { AiSettings } from "@/components/AiSettings";
import { DEFAULTS, SETTINGS_SCRIPT } from "@/lib/settings";
import "./globals.css";

export const metadata: Metadata = {
  title: "TaleLeaf",
  description: "Read your books with a companion that never spoils the story.",
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  // Set in proxy.ts. Without it, the browser refuses to run a script.
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    // The script below may change data-mode before React starts, which is expected.
    <html lang="en" data-mode={DEFAULTS.mode} suppressHydrationWarning>
      <head>
        {/* Browsers hide the nonce from React, which would otherwise complain. */}
        <script nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: SETTINGS_SCRIPT }} />
      </head>
      <body className="font-sans antialiased">
        {children}
        <AiSettings />
        <AccountSettings />
      </body>
    </html>
  );
}
