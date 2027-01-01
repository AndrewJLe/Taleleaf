import type { Metadata } from "next";
import { VoicePreview } from "@/components/VoicePreview";

export const metadata: Metadata = { title: "Hear a narrator · TaleLeaf", robots: { index: false } };

export default function VoicesPage() {
  return <VoicePreview />;
}
