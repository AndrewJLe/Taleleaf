import type { Metadata } from "next";
import { PublicScreen } from "@/components/PublicScreen";

// It's for whoever has the link, not for search engines.
export const metadata: Metadata = { title: "A reader’s books · TaleLeaf", robots: { index: false, follow: false } };

export default async function PublicPage({ params }: { params: Promise<{ handle: string }> }) {
  const { handle } = await params;
  return <PublicScreen handle={handle} />;
}
