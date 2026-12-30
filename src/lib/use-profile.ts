"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { useAccount } from "./account";
import { db } from "./db";
import { nameOf } from "./public-profile";
import type { Profile } from "./types";

/** The reader's own profile, and what to call them. */
export function useMe(): { name: string; profile: Profile | undefined } {
  const profile = useLiveQuery(() => db.profile.get("me"));
  const account = useAccount();
  return { name: nameOf(profile, account.name), profile };
}
