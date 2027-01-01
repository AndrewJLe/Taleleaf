import "@fontsource-variable/figtree";
import "@fontsource-variable/literata";
import "@fontsource-variable/literata/wght-italic.css";
// More fonts to read in. The browser only fetches the ones in use.
import "@fontsource-variable/atkinson-hyperlegible-next";
import "@fontsource-variable/atkinson-hyperlegible-next/wght-italic.css";
import "@fontsource-variable/figtree/wght-italic.css";
import "@fontsource-variable/lora";
import "@fontsource-variable/lora/wght-italic.css";
import "@fontsource-variable/merriweather";
import "@fontsource-variable/merriweather/wght-italic.css";
import "@fontsource/opendyslexic";
import "@fontsource/opendyslexic/400-italic.css";
import "@fontsource/opendyslexic/700.css";
import type { Metadata } from "next";
import { headers } from "next/headers";
import type { ReactNode } from "react";
import { AccountSettings } from "@/components/AccountSettings";
import { AiSettings } from "@/components/AiSettings";
import { BackupDialog } from "@/components/BackupDialog";
import { Offline } from "@/components/Offline";
import { AskFirstHost } from "@/components/AskFirst";
import { ThemeEditorHost } from "@/components/ThemeEditor";
import { DEFAULTS, SETTINGS_SCRIPT } from "@/lib/settings";
import "./globals.css";

export const metadata: Metadata = {
  title: "TaleLeaf",
  description: "Read your books with a companion that never spoils the story.",
  appleWebApp: { title: "TaleLeaf", statusBarStyle: "default" },
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  // Set in proxy.ts. Without it, the browser refuses to run a script.
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    // The script below may change these before React starts, which is expected.
    <html lang="en" data-mode={DEFAULTS.mode} data-theme={DEFAULTS.theme} suppressHydrationWarning>
      <head>
        {/* Browsers hide the nonce from React, which would otherwise complain. */}
        <script nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: SETTINGS_SCRIPT }} />
      </head>
      <body className="font-sans antialiased">
        {children}
        <Offline />
        <ThemeEditorHost />
        <AskFirstHost />
        <AiSettings />
        <AccountSettings />
        <BackupDialog />
      </body>
    </html>
  );
}
