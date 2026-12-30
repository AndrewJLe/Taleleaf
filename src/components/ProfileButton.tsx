"use client";

import Link from "next/link";
import { useMe } from "@/lib/use-profile";

/** The way to the reader's profile. */
export function ProfileButton() {
  const { name } = useMe();
  return (
    <Link
      href="/profile"
      aria-label="Your profile"
      className="btn-quiet gap-2.5 rounded-full py-1 pr-4 pl-1.5 max-sm:pr-1.5"
    >
      <Face name={name} className="size-9 text-base" />
      <span className="max-sm:hidden">Profile</span>
    </Link>
  );
}

/** The first letter of someone's name. */
export function Face({ name, className }: { name: string; className: string }) {
  return (
    <span
      aria-hidden
      className={`grid shrink-0 place-items-center rounded-full bg-leaf font-serif font-semibold text-on-leaf ${className}`}
    >
      {[...name][0]?.toUpperCase() ?? "R"}
    </span>
  );
}
