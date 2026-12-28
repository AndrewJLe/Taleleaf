import "@fontsource-variable/figtree";
import "@fontsource-variable/literata";
import "@fontsource-variable/literata/wght-italic.css";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AccountSettings } from "@/components/AccountSettings";
import { AiSettings } from "@/components/AiSettings";
import { DEFAULTS, MODE_SCRIPT } from "@/lib/settings";
import "./globals.css";

export const metadata: Metadata = {
  title: "TaleLeaf",
  description: "Read your books with a companion that never spoils the story.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // The script below may change data-mode before React starts, which is expected.
    <html lang="en" data-mode={DEFAULTS.mode} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: MODE_SCRIPT }} />
      </head>
      <body className="font-sans antialiased">
        {children}
        <AiSettings />
        <AccountSettings />
      </body>
    </html>
  );
}
