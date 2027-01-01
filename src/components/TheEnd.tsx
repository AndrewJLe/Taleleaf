"use client";

import { useLiveQuery } from "dexie-react-hooks";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { authorOf, progressLabel, readNext, titleOf } from "@/lib/books";
import { db } from "@/lib/db";
import type { Book, Guess, Note } from "@/lib/types";
import { useSettings } from "@/lib/use-settings";
import { Cover } from "./Cover";
import { OpenGuess } from "./Guesses";
import { Some } from "./More";
import { Spring } from "./Spring";

/** How many books to offer. More than this is what the library is for. */
const OFFERED = 3;
/** How many guesses show before the rest are asked for. */
const GUESSED = 3;

interface Props {
  book: Book;
  notes: Note[];
  /** What the reader thought would happen. */
  guesses: Guess[];
  chapterTitle: (chapter: number) => string;
  onNotes: () => void;
  /** Missing if there's no guide to tell the story. */
  onStory?: () => void;
  onClose: () => void;
}

/** What comes after the last page: a cheer from Spring, a look back, and something to read next. */
export function TheEnd({ book, notes, guesses, chapterTitle, onNotes, onStory, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const away = useSettings().spring === "never";
  useEffect(() => {
    const el = dialog.current;
    el?.showModal();
    // Not a button, as whoever got here with a key may press it again.
    title.current?.focus();
    return () => el?.close();
  }, []);
  const next = useLiveQuery(async () => {
    const [books, files] = await Promise.all([db.books.toArray(), db.texts.toCollection().primaryKeys()]);
    return readNext(books, book.id, new Set(files)).slice(0, OFFERED);
  }, [book.id]);

  return (
    <dialog
      ref={dialog}
      aria-labelledby="the-end"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="m-auto w-[520px] max-w-[calc(100vw-1.5rem)] rounded-2xl bg-panel p-0 text-ink shadow-2xl backdrop:bg-black/50"
    >
      <div className="max-h-[calc(100dvh-2rem)] overflow-y-auto px-5 pt-4 pb-4 sm:px-8 sm:pb-6">
        <Spring mood="found" size={116} className="mx-auto" />
        <h2
          ref={title}
          id="the-end"
          tabIndex={-1}
          className="mt-2 text-center font-serif text-[27px] leading-tight font-semibold tracking-tight wrap-break-word outline-none"
        >
          You finished {titleOf(book)}!
        </h2>

        {guesses.length > 0 && (
          <section className="mt-5">
            <h3 className="font-semibold text-muted">
              {away ? "You guessed" : `Spring kept your ${guesses.length === 1 ? "guess" : "guesses"}`}
            </h3>
            <Some list={guesses} most={GUESSED} what="guesses">
              {(some) => (
                <ul className="mt-2 space-y-2">
                  {some.map((guess) => (
                    <li key={guess.id} className="rounded-xl bg-notice px-4 py-3">
                      <OpenGuess guess={guess} where={chapterTitle(guess.chapter)} />
                    </li>
                  ))}
                </ul>
              )}
            </Some>
          </section>
        )}

        {(notes.length > 0 || onStory) && (
          <section className="mt-5">
            <h3 className="font-semibold text-muted">Look back</h3>
            <div className="mt-2 grid auto-cols-fr grid-flow-col gap-2.5">
              {notes.length > 0 && <Back name="Your notes" about={countOf(notes)} onClick={onNotes} />}
              {onStory && <Back name="The story" about="Chapter by chapter" onClick={onStory} />}
            </div>
          </section>
        )}

        {/* Undefined while loading, so that nothing is said about an empty library too soon. */}
        {next && next.length > 0 && (
          <section className="mt-5">
            <h3 className="font-semibold text-muted">What to read next</h3>
            <ul className="-mx-2 mt-1">
              {next.map((b) => (
                <li key={b.id}>
                  <Link href={`/read/${b.id}`} className="flex items-center gap-3.5 rounded-lg px-2 py-2 hover:bg-tint">
                    <Cover book={b} className="aspect-[2/3] w-11 shrink-0 rounded-sm" />
                    <span className="min-w-0">
                      <span className="line-clamp-2 font-serif text-[17px] leading-snug font-semibold">
                        {titleOf(b)}
                      </span>
                      <span className="block truncate text-muted">
                        {[authorOf(b), progressLabel(b)].filter(Boolean).join(" · ")}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <div className="mt-5 flex flex-wrap justify-center gap-2.5">
          <Link href="/library" className="btn-main px-6 max-sm:px-4">
            {next?.length === 0 ? "Find your next book" : "Go to your library"}
          </Link>
          <button className="btn-plain px-6 max-sm:px-4" onClick={onClose}>
            Back to the page
          </button>
        </div>
      </div>
    </dialog>
  );
}

const Back = ({ name, about, onClick }: { name: string; about: string; onClick: () => void }) => (
  <button className="rounded-xl border border-line px-4 py-3 text-left max-sm:px-3 hover:bg-tint" onClick={onClick}>
    <span className="block font-semibold">{name}</span>
    <span className="block text-muted">{about}</span>
  </button>
);

/** Highlights without a word written about them aren't what anyone would call notes. */
function countOf(notes: Note[]): string {
  const written = notes.filter((n) => n.text).length;
  const rest = notes.length - written;
  const some = (n: number, one: string) => (n === 0 ? [] : [`${n} ${one}${n === 1 ? "" : "s"}`]);
  return [...some(written, "note"), ...some(rest, "highlight")].join(" and ");
}
