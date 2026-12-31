"use client";

import { useLiveQuery } from "dexie-react-hooks";
import Link from "next/link";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { LONGEST } from "@/lib/limits";
import { goPrivate, goPublic, startAccount, syncNow, useAccount } from "@/lib/account";
import { authorOf, coverColor, sortBooks, titleOf } from "@/lib/books";
import { db } from "@/lib/db";
import { saveProfile } from "@/lib/profile";
import { isOn, publicProfile, SHOW_NAMES } from "@/lib/public-profile";
import { type Show, SHOWS } from "@/lib/types";
import { useMe } from "@/lib/use-profile";
import { openAccount } from "./AccountSettings";
import { Backdrop } from "./Backdrop";
import { Cover } from "./Cover";
import { PencilIcon } from "./icons";
import { PublicProfileView } from "./PublicScreen";
import { ProfileHead, ProfileShelf } from "./PublicView";
import { LooksMenu } from "./LooksMenu";
import { SettingsMenu } from "./SettingsMenu";
import { SpringTalk } from "./Spring";
import { Switch } from "./settings/fields";
import { BackArrow } from "./story/parts";

const EMPTY: Record<Show, string> = {
  reading: "Nothing on the go at the moment.",
  favorites: "Press the heart on a book in your library to add it here.",
  finished: "Books you finish show here.",
  next: "Books you’ve added but not started show here.",
};

export function ProfileScreen() {
  const books = useLiveQuery(() => db.books.toArray());
  const { name, profile } = useMe();
  /** Whether it's showing what other people see. */
  const [looking, setLooking] = useState(false);
  useEffect(startAccount, []);
  const sorted = sortBooks(books ?? [], "recent");

  return (
    <div className="relative isolate flex min-h-dvh flex-col bg-shell">
      <Backdrop column={1000} sheet={false} />
      <header className="flex min-h-16 items-center justify-between gap-4 border-b border-line bg-panel px-4 sm:px-7">
        {looking ? (
          <>
            <button className="btn-text inline-flex min-h-11 items-center gap-2.5" onClick={() => setLooking(false)}>
              <BackArrow />
              Back to editing
            </button>
            <span className="rounded-full bg-note px-4 py-1.5 font-semibold text-leaf-strong">
              What other people see
            </span>
          </>
        ) : (
          <>
            <Link href="/library" className="btn-text inline-flex min-h-11 items-center gap-2.5">
              <BackArrow />
              My Library
            </Link>
            <span className="flex gap-1">
              <LooksMenu />
              <SettingsMenu />
            </span>
          </>
        )}
      </header>
      <main
        data-spring-box
        className="mx-auto w-full max-w-[1180px] flex-1 bg-panel px-4.5 py-7 md:my-6 md:rounded-xl md:border md:border-line md:px-10 md:py-9 md:shadow-[0_18px_44px_-22px_rgb(10_30_20/0.45)]">
        {looking ? (
          <PublicProfileView profile={publicProfile(name, books ?? [], profile?.hidden)} />
        ) : (
          books && (
            <div className="grid gap-10 md:grid-cols-[minmax(0,1fr)_330px] md:gap-12">
              <div className="min-w-0">
                <ProfileHead
                  name={name}
                  title={<NameField name={name} />}
                  counts={SHOWS.map((show) => ({ show, count: books.filter((b) => isOn(b, show)).length }))}
                  friend={
                    <SpringTalk
                      mood="hello"
                      says={
                        books.some((b) => isOn(b, "finished"))
                          ? "Look how far we’ve read!"
                          : books.some((b) => isOn(b, "reading"))
                            ? "I wonder how it ends!"
                            : "What shall we read first?"
                      }
                      size={96}
                    />
                  }
                />
                {SHOWS.map((show) => (
                  <ProfileShelf
                    key={show}
                    show={show}
                    empty={EMPTY[show]}
                    books={sorted
                      .filter((b) => isOn(b, show))
                      .map((book) => ({
                        key: book.id,
                        title: titleOf(book),
                        author: authorOf(book),
                        color: coverColor(book),
                        cover: (
                          <Cover
                            book={book}
                            className="aspect-[2/3] w-full overflow-hidden rounded-md shadow-[0_14px_24px_-14px_rgb(0_0_0/0.45)]"
                          />
                        ),
                      }))}
                  />
                ))}
              </div>
              <Sharing handle={profile?.handle} hidden={profile?.hidden ?? []} onLook={() => setLooking(true)} />
            </div>
          )
        )}
      </main>
    </div>
  );
}

function NameField({ name }: { name: string }) {
  const [editing, setEditing] = useState(false);
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (editing) box.current?.select();
  }, [editing]);
  if (!editing) {
    return (
      <h1 className="reveal flex items-center gap-2 font-serif text-[32px] leading-tight font-semibold">
        <span className="min-w-0 wrap-break-word">{name}</span>
        <button
          aria-label="Change your name"
          title="Change your name"
          className="btn-icon on-hover"
          onClick={() => setEditing(true)}
        >
          <PencilIcon />
        </button>
      </h1>
    );
  }
  return (
    <form
      className="flex max-w-md flex-wrap gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        void saveProfile({ name: box.current!.value.trim().slice(0, LONGEST.profile) || undefined }).then(() => syncNow());
        setEditing(false);
      }}
    >
      <input
        ref={box}
        aria-label="Your name"
        defaultValue={name}
        maxLength={LONGEST.profile}
        className="min-h-11 min-w-0 flex-1 field px-3 text-lg"
        onKeyDown={(e) => {
          if (e.key === "Escape") setEditing(false);
        }}
      />
      <button className="btn-main">Save</button>
      <button type="button" className="btn-plain" onClick={() => setEditing(false)}>
        Cancel
      </button>
    </form>
  );
}

/** Who can see the profile, and what's on it. */
function Sharing({ handle, hidden, onLook }: { handle?: string; hidden: Show[]; onLook: () => void }) {
  const account = useAccount();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [copied, setCopied] = useState(false);
  const open = handle !== undefined;
  const signedIn = account.status === "in";
  const link = open && typeof window !== "undefined" ? `${location.origin}/reader/${handle}` : "";

  async function set(next: boolean) {
    if (busy || next === open) return;
    if (!signedIn) return openAccount();
    setBusy(true);
    setFailed(false);
    setCopied(false);
    try {
      await (next ? goPublic() : goPrivate());
    } catch (e) {
      console.error("Could not change who sees the profile", e);
      setFailed(true);
    }
    setBusy(false);
  }
  const choice = (label: string, on: boolean, value: boolean): ReactNode => (
    <button
      aria-pressed={on}
      disabled={busy}
      className="min-h-10.5 rounded-lg font-semibold text-muted aria-pressed:bg-panel aria-pressed:text-ink aria-pressed:shadow"
      onClick={() => void set(value)}
    >
      {label}
    </button>
  );

  return (
    <aside className="self-start rounded-2xl border border-line p-5">
      <h2 className="text-lg font-semibold">Who can see this</h2>
      <div className="mt-3 grid grid-cols-2 gap-1 rounded-xl bg-shell p-1">
        {choice("Only me", !open, false)}
        {choice("Anyone", open, true)}
      </div>
      <div role="status">
        {failed && (
          <p className="mt-3 rounded-lg bg-notice px-3.5 py-2.5">
            {open
              ? "That didn’t work, so your profile is still public. Check your connection, then try again."
              : "That didn’t work, so your profile is still private. Check your connection, then try again."}
          </p>
        )}
      </div>
      {!open ? (
        <p className="mt-3 text-muted">
          Your profile is private. Nobody else can open it.
          {!signedIn && " To share it, sign in first."}
        </p>
      ) : (
        <>
          <div className="mt-4 flex gap-2">
            <input
              readOnly
              aria-label="Link to your profile"
              value={link}
              className="min-h-11 min-w-0 flex-1 field px-3 text-[15px]"
              onFocus={(e) => e.target.select()}
            />
            <button
              className="btn-plain px-4"
              onClick={() => void navigator.clipboard.writeText(link).then(() => setCopied(true))}
            >
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
          <h3 className="mt-5 font-semibold">What they see</h3>
          {SHOWS.map((show) => (
            <Switch
              key={show}
              label={SHOW_NAMES[show]}
              on={!hidden.includes(show)}
              onChange={(on) =>
                void saveProfile({ hidden: on ? hidden.filter((s) => s !== show) : [...hidden, show] }).then(() =>
                  syncNow(),
                )
              }
            />
          ))}
          <button className="btn-plain mt-3 w-full" onClick={onLook}>
            See what others see
          </button>
          <p className="mt-3 text-[15px] text-muted">
            If you make it private, this link stops working for good. Sharing it again makes a new one.
          </p>
        </>
      )}
      <p className="mt-4 border-t border-line pt-3.5 text-[15px] text-muted">
        Never shown: your email, notes, highlights, guides, questions, or the page you’re on.
      </p>
    </aside>
  );
}
