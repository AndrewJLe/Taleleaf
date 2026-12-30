import { db } from "./db";
import type { Profile } from "./types";

export async function saveProfile(change: Partial<Omit<Profile, "id" | "changedAt">>): Promise<void> {
  await db.transaction("rw", db.profile, async () => {
    const old = await db.profile.get("me");
    await db.profile.put({ ...old, ...change, id: "me", changedAt: Date.now() });
  });
}
