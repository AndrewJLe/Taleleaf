"use client";

import { useEffect, useRef } from "react";
import type { Guide, GuideEntry } from "@/lib/guide";
import { roleOf } from "@/lib/story";
import type { Note } from "@/lib/types";
import { Leaf } from "./Leaf";
import { Spring } from "./Spring";

/** Less than this and the chapter before is needed too. */
const ENOUGH = 260;
/** How long someone has to be away to be reminded, in days. */
export const AWAY = 3;

export const daysSince = (time: number | null, now = Date.now()) =>
  time === null ? 0 : Math.floor((now - time) / 86_400_000);

interface Props {
  guide: Guide;
  /** How long it's been, if that's why it's showing. */
  days: number;
  /** The page they're on. */
  where: string;
  /** Who the page names. */
  here: GuideEntry[];
  note?: Note;
  chapterTitle: (chapter: number) => string;
  onMore: () => void;
  onOpenEntry: (entry: GuideEntry) => void;
  onClose: () => void;
}

/** A reminder of the last chapters, for someone coming back to a book or who has lost the thread. */
export function StorySoFar({ guide, days, where, here, note, chapterTitle, onMore, onOpenEntry, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = dialog.current;
    el?.showModal();
    return () => el?.close();
  }, []);
  const { story } = guide;
  const last = story.slice(-1);
  const shown = (last[0]?.text.length ?? 0) < ENOUGH ? story.slice(-2) : last;
  const people = here.filter((e) => e.kind === "character").slice(0, 4);

  return (
    <dialog
      ref={dialog}
      aria-labelledby="so-far"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="m-auto w-[600px] max-w-[calc(100vw-1.5rem)] rounded-2xl bg-panel p-0 text-ink shadow-2xl backdrop:bg-black/50"
    >
      <div className="max-h-[calc(100dvh-2rem)] overflow-y-auto px-5 pt-5 pb-4 sm:px-8 sm:pt-7 sm:pb-6">
        <div className="flex items-center gap-4">
          <div className="min-w-0 flex-1">
            <p className="text-muted">
              {days > 0 ? `It’s been ${days} days. You’re ${where}.` : `Up to where you are: ${where}.`}
            </p>
            <h2 id="so-far" className="mt-0.5 font-serif text-[27px] leading-tight font-semibold tracking-tight">
              The story so far
            </h2>
          </div>
          <Spring mood={days > 0 ? "hello" : "reading"} size={104} className="-my-2" />
        </div>
        {shown.map(({ chapter, text }) => (
          <section key={chapter} className="mt-4">
            <h3 className="font-semibold text-muted">{chapterTitle(chapter)}</h3>
            <p className="mt-0.5 font-serif text-lg leading-relaxed">{text}</p>
          </section>
        ))}
        {story.length > shown.length && (
          <button className="btn-text mt-1.5 min-h-11" onClick={onMore}>
            Earlier chapters
          </button>
        )}
        {people.length > 0 && (
          <section className="mt-4">
            <h3 className="font-semibold text-muted">Who’s here</h3>
            <ul className="-mx-2 mt-1 grid sm:grid-cols-2">
              {people.map((entry) => (
                <li key={entry.id}>
                  <button
                    className="flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left hover:bg-tint"
                    onClick={() => onOpenEntry(entry)}
                  >
                    <Leaf entry={entry} />
                    <span className="min-w-0">
                      <span className="block font-serif text-[17px] leading-snug font-semibold">{entry.name}</span>
                      <span className="line-clamp-2 leading-snug text-muted">{roleOf(entry)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
        {note && (
          <section className="mt-4">
            <h3 className="font-semibold text-muted">Your last note</h3>
            <p className="mt-0.5 line-clamp-4 whitespace-pre-wrap">{note.text}</p>
          </section>
        )}
        <button autoFocus className="btn-main mt-6 px-6" onClick={onClose}>
          Keep reading
        </button>
      </div>
    </dialog>
  );
}
