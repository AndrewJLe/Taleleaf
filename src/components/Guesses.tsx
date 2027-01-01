"use client";

import { useEffect, useRef, useState } from "react";
import { stateOf } from "@/lib/books";
import { db } from "@/lib/db";
import { discardDraft, draftOf, useDraft } from "@/lib/drafts";
import { isSealed, sealGuess } from "@/lib/guesses";
import { LONGEST } from "@/lib/limits";
import { isFull } from "@/lib/storage";
import type { Book, Guess, Place } from "@/lib/types";
import { offerUndo } from "@/lib/undo";
import { BinIcon, SealIcon } from "./icons";
import { Listener } from "./Listener";
import { Some } from "./More";
import { Chevron } from "./story/parts";

/** How many show before the rest are asked for. */
const SHOWN = 5;

interface Props {
  book: Book;
  guesses: Guess[];
  /** The page being read. */
  place: Place;
  /** Goes up when someone asks to write one from elsewhere. */
  asked: number;
  chapterTitle: (chapter: number) => string;
}

/** Where guesses are written, and kept out of sight until the book is finished. */
export function Guesses({ book, guesses, place, asked, chapterTitle }: Props) {
  const key = draftOf.guess(book.id);
  const draft = useDraft(key);
  const [writing, setWriting] = useState(false);
  const [open, setOpen] = useState(false);
  const [letters, setLetters] = useState(0);
  const [failed, setFailed] = useState<string | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const finished = stateOf(book) === "finished";
  // One that's half-written is never hidden, not even by finishing the book.
  const form = draft.unsaved || (writing && !finished);
  const text = draft.text.trim();

  useEffect(() => {
    if (asked) setWriting(true);
  }, [asked]);
  useEffect(() => {
    if (writing) box.current?.focus();
  }, [writing, asked]);

  async function save(change: () => Promise<unknown>) {
    try {
      await change();
      setFailed(null);
      return true;
    } catch (error) {
      console.error(error);
      setFailed(
        isFull(error)
          ? "Your browser is out of storage space, so nothing was changed. Free up some disk space, then try again."
          : "That didn’t save. Please try again.",
      );
      return false;
    }
  }

  async function seal() {
    if (!text) return;
    const sealed = await save(async () => {
      const guess = await sealGuess(book.id, place, text);
      // The only chance to fix a slip, as it can't be seen after this.
      offerUndo("Sealed until you finish the book", async () => {
        await db.guesses.delete(guess.id);
        draft.write(guess.text);
      });
    });
    if (!sealed) return;
    draft.done();
    setWriting(false);
  }

  if (finished && !form && guesses.length === 0) return null;
  const sealed = guesses.filter((g) => isSealed(g, book)).length;
  const name = sealed === guesses.length ? "Sealed guesses" : "Your guesses";

  return (
    <section aria-label="Guesses" className="mt-2">
      {form ? (
        <form
          className="px-2.5"
          onSubmit={(e) => {
            e.preventDefault();
            void seal();
          }}
        >
          <Listener writing mood="secret" says="I won’t tell until the end" beat={letters} size={84}>
            <textarea
              ref={box}
              aria-label="What do you think will happen?"
              placeholder="What do you think will happen?"
              rows={3}
              maxLength={LONGEST.guess}
              value={draft.text}
              onChange={(e) => {
                setLetters((n) => n + 1);
                draft.write(e.target.value);
              }}
              onKeyDown={(e) => {
                if (e.key !== "Enter" || !(e.ctrlKey || e.metaKey)) return;
                e.preventDefault();
                void seal();
              }}
              className="block w-full resize-y rounded-[10px] bg-transparent px-3.5 py-2.5 outline-none placeholder:text-muted placeholder:opacity-100"
            />
          </Listener>
          <p className="mt-2 text-sm text-muted">You won’t see it again until you finish the book.</p>
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <button className="btn-main min-h-10.5 px-4" disabled={!text}>
              Seal it
            </button>
            <button
              type="button"
              className="btn-plain min-h-10.5 px-4"
              onClick={() => {
                discardDraft(key, "Guess discarded");
                setWriting(false);
              }}
            >
              Cancel
            </button>
          </div>
        </form>
      ) : (
        !finished && (
          <button
            className="flex min-h-10.5 w-full items-center gap-2 rounded-lg px-2.5 text-left font-semibold text-leaf hover:bg-shell"
            onClick={() => setWriting(true)}
          >
            <SealIcon />
            Guess what happens
          </button>
        )
      )}
      {failed && (
        <p role="status" className="mx-2.5 mt-2 text-sm text-danger">
          {failed}
        </p>
      )}

      {guesses.length > 0 && (
        <>
          <h3>
            <button
              aria-expanded={open}
              className="flex min-h-10.5 w-full items-center gap-2 rounded-lg px-2.5 text-left font-semibold hover:bg-shell"
              onClick={() => setOpen(!open)}
            >
              <Chevron className={`text-muted ${open ? "" : "-rotate-90"}`} />
              <span className="min-w-0 flex-1 truncate">{name}</span>
              <span className="font-normal text-muted">{guesses.length}</span>
            </button>
          </h3>
          {open && (
            <Some list={guesses} most={SHOWN} what="guesses">
              {(some) => (
                <ul>
                  {some.map((guess) => (
                    <li key={guess.id} className="flex items-start gap-2.5 rounded-xl px-2.5 py-1.5 hover:bg-shell">
                      <div className="min-w-0 flex-1 py-1">
                        {isSealed(guess, book) ? (
                          <p className="text-muted">
                            Sealed in {chapterTitle(guess.chapter)}, {day(guess.createdAt)}
                          </p>
                        ) : (
                          <OpenGuess guess={guess} where={chapterTitle(guess.chapter)} />
                        )}
                      </div>
                      <button
                        aria-label="Delete this guess"
                        title="Delete"
                        className="btn-icon"
                        onClick={() =>
                          void save(async () => {
                            await db.guesses.delete(guess.id);
                            offerUndo("Deleted the guess", () => db.guesses.put(guess));
                          })
                        }
                      >
                        <BinIcon />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </Some>
          )}
        </>
      )}
    </section>
  );
}

/** What was guessed, with where the reader was when they thought so. */
export const OpenGuess = ({ guess, where }: { guess: Guess; where: string }) => (
  <>
    <p className="font-serif text-[17px] leading-relaxed whitespace-pre-wrap wrap-break-word">“{guess.text}”</p>
    <p className="mt-0.5 text-sm text-muted">
      {where}, {day(guess.createdAt)}
    </p>
  </>
);

const day = (at: number) => new Date(at).toLocaleDateString(undefined, { dateStyle: "medium" });
