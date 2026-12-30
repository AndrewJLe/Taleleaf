import type { Metadata } from "next";
import { Library } from "@/components/Library";

export const metadata: Metadata = { title: "My Library · TaleLeaf" };

export default function LibraryPage() {
  return <Library />;
}
