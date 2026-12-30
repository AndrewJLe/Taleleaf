import type { Metadata } from "next";
import { ProfileScreen } from "@/components/ProfileScreen";

export const metadata: Metadata = { title: "Your profile · TaleLeaf" };

export default function ProfilePage() {
  return <ProfileScreen />;
}
