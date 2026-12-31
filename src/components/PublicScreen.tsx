"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { fetchPublic } from "@/lib/account";
import type { PublicProfile } from "@/lib/public-profile";
import { Backdrop } from "./Backdrop";
import { Logo } from "./Logo";
import { ProfileHead, ProfileShelf } from "./PublicView";
import { Spring } from "./Spring";

/** Someone's profile, for whoever they've given the link to. */
export function PublicScreen({ handle }: { handle: string }) {
  const [profile, setProfile] = useState<PublicProfile | "none" | "failed" | null>(null);
  useEffect(() => {
    let live = true;
    fetchPublic(handle).then(
      (found) => live && setProfile(found ?? "none"),
      (e) => {
        console.error("Could not load a profile", e);
        if (live) setProfile("failed");
      },
    );
    return () => {
      live = false;
    };
  }, [handle]);
  return (
    <div className="relative isolate flex min-h-dvh flex-col bg-shell">
      <Backdrop column={860} sheet={false} />
      <header className="border-b border-line bg-panel px-4 py-2.5 sm:px-7">
        <Link href="/" className="inline-flex min-h-11 items-center" aria-label="TaleLeaf home">
          <Logo />
        </Link>
      </header>
      <main
        data-spring-box
        className="mx-auto w-full max-w-[940px] flex-1 bg-panel px-4.5 py-7 md:my-6 md:rounded-xl md:border md:border-line md:px-10 md:py-9">
        {profile === null ? (
          <p role="status" className="text-muted">
            Loading…
          </p>
        ) : typeof profile === "string" ? (
          <div className="py-10 text-center">
            <Spring mood="sorry" size={148} className="mx-auto mb-2" />
            <h1 className="font-serif text-2xl font-semibold">
              {profile === "none" ? "There’s no profile here" : "This profile couldn’t be loaded"}
            </h1>
            <p className="mt-2 text-muted">
              {profile === "none"
                ? "The link may be wrong, or its reader may have made it private."
                : "Check your connection, then try again."}
            </p>
          </div>
        ) : (
          <PublicProfileView profile={profile} />
        )}
      </main>
    </div>
  );
}

/** Also shown to the reader, as what other people see. */
export function PublicProfileView({ profile }: { profile: PublicProfile }) {
  const { name, shelves } = profile;
  return (
    <>
      <ProfileHead name={name} counts={shelves} />
      {shelves.map(({ show, books }) => (
        <ProfileShelf key={show} show={show} books={books.map((b, i) => ({ key: `${i}`, ...b }))} />
      ))}
      {shelves.every((s) => s.books.length === 0) && <p className="mt-8 text-muted">No books to show yet.</p>}
    </>
  );
}
