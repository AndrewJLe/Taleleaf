"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";
import type { GuideEntry } from "@/lib/guide";
import type { Recap } from "@/lib/recap";
import { roleOf } from "@/lib/story";
import { NoteIcon } from "./icons";
import { Leaf } from "./Leaf";
import { Spring } from "./Spring";

/** How many people and notes to show. The rest are a tap away. */
const PEOPLE = 3;
const KEPT = 3;
/** A summary longer than this is more than a paragraph, and starts out shortened. */
const PARAGRAPH = 1000;

interface Props {
  /** "Chapter IV", or whatever the chapter goes by. */
  chapter: string;
  /** "Chapter V", or nothing if the next one doesn't have a number. */
  next: string;
  /** How long the next one takes to read. */
  time: string;
  recap: Recap;
  /** Said when the guide doesn't know the whole chapter. */
  behind: string | null;
  /** Whether it's on screen, and not on its way in or out. Spring only comes then. */
  here: boolean;
  onOpenEntry: (entry: GuideEntry) => void;
  onPeople: () => void;
  onNotes: () => void;
  onGuess: () => void;
  onNext: () => void;
}

/** What comes between two chapters, in the place of a page: what happened, who was new, and the way on. */
export function ChapterPause(props: Props) {
  const { chapter, next, time, recap, behind, here, onOpenEntry, onPeople, onNotes, onGuess, onNext } = props;
  const { summary, met, changed, kept } = recap;
  const [whole, setWhole] = useState(false);
  const long = summary.length > PARAGRAPH && !whole;
  const scroller = useRef<HTMLDivElement>(null);
  /** Whether there's more below. A paragraph can end right at the bottom, which would look like the end. */
  const [more, setMore] = useState(false);
  useEffect(() => {
    const el = scroller.current!;
    const look = () => setMore(el.scrollHeight - el.scrollTop - el.clientHeight > 8);
    const watcher = new ResizeObserver(look);
    for (const part of [el, el.firstElementChild!]) watcher.observe(part);
    el.addEventListener("scroll", look, { passive: true });
    return () => {
      watcher.disconnect();
      el.removeEventListener("scroll", look);
    };
  }, []);
  const told = !!summary || met.length + changed.length > 0;

  return (
    <div
      data-spring-box
      className="mx-auto flex h-full max-w-[520px] flex-col font-sans"
      // The page turns when its sides are touched, but not by what's pressed on it.
      onClick={(e) => e.target instanceof Element && e.target.closest("button") && e.stopPropagation()}
    >
      <div
        ref={scroller}
        className={`-mx-2 min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 ${more ? "mask-b-from-[calc(100%-4.5rem)]" : ""}`}
      >
        <div className="space-y-5 pb-4">
          <div className="flex items-center gap-3">
            <h2 className="min-w-0 flex-1 font-serif text-[27px] leading-tight font-semibold tracking-tight wrap-break-word">
              {/* A number on a line of its own looks like a mistake. */}
              That was {chapter.replace(/^(\w+) (\S+)$/, "$1\u00a0$2")}
            </h2>
            <Spring mood={here ? "found" : null} size={92} className="-mt-1" />
          </div>

          {summary && (
            <Part title="What happened">
              <p className={`font-serif text-[17px] leading-relaxed ${long ? "line-clamp-12" : ""}`}>{summary}</p>
              {long && (
                <button className="btn-text min-h-11" onClick={() => setWhole(true)}>
                  Show all of it
                </button>
              )}
            </Part>
          )}
          {behind && (
            <p role="status" className="text-muted">
              {behind}
            </p>
          )}

          {met.length > 0 && (
            <Part title="Who you met">
              <People
                people={met.slice(0, PEOPLE).map((entry) => ({ entry, text: roleOf(entry) }))}
                onOpen={onOpenEntry}
              />
              {met.length > PEOPLE && (
                <button className="btn-text min-h-11" onClick={onPeople}>
                  And {met.length - PEOPLE} more
                </button>
              )}
            </Part>
          )}
          {changed.length > 0 && (
            <Part title="What changed">
              <People people={changed} onOpen={onOpenEntry} />
            </Part>
          )}

          {/* With a guide there's enough to read already. */}
          {!told && kept.length > 0 && (
            <Part title="What you kept">
              <ul className="mt-1 space-y-3">
                {kept.slice(0, KEPT).map(({ id, quote, text }) => (
                  <li key={id} className="space-y-1">
                    {quote && (
                      <p className="line-clamp-3 font-serif text-[17px] leading-relaxed">
                        <span className="bg-note box-decoration-clone px-0.5">{quote}</span>
                      </p>
                    )}
                    {text && (
                      <p className="flex gap-2">
                        <span className="mt-1 shrink-0 text-leaf">
                          <NoteIcon />
                        </span>
                        <span className="line-clamp-4 min-w-0 whitespace-pre-wrap wrap-break-word">{text}</span>
                      </p>
                    )}
                  </li>
                ))}
              </ul>
              {kept.length > KEPT && (
                <button className="btn-text min-h-11" onClick={onNotes}>
                  And {kept.length - KEPT} more
                </button>
              )}
            </Part>
          )}
        </div>
      </div>

      <div className="flex shrink-0 flex-col items-center border-t border-line pt-3">
        <button className="btn-main w-full" onClick={onNext}>
          {next ? `Read ${next}` : "Read on"}
        </button>
        <div className="flex w-full items-center justify-between gap-3">
          <p className="text-sm text-muted">{time}</p>
          <button className="btn-text mx-0 min-h-11" onClick={onGuess}>
            Guess what happens
          </button>
        </div>
      </div>
    </div>
  );
}

const Part = ({ title, children }: { title: string; children: ReactNode }) => (
  <section>
    <h3 className="font-semibold text-muted">{title}</h3>
    {children}
  </section>
);

const People = ({
  people,
  onOpen,
}: {
  people: { entry: GuideEntry; text: string }[];
  onOpen: (entry: GuideEntry) => void;
}) => (
  <ul className="-mx-2 mt-0.5">
    {people.map(({ entry, text }) => (
      <li key={entry.id}>
        <button
          className="flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left hover:bg-tint"
          onClick={() => onOpen(entry)}
        >
          <Leaf entry={entry} />
          <span className="min-w-0">
            <span className="block font-serif text-[17px] leading-snug font-semibold">{entry.name}</span>
            <span className="line-clamp-3 leading-snug text-muted">{text}</span>
          </span>
        </button>
      </li>
    ))}
  </ul>
);
