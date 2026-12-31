"use client";

import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { fold, type Found, MOST_FOUND, search } from "@/lib/search";
import { highlightsOf } from "@/lib/text";
import type { Chapter, Note, Place } from "@/lib/types";
import { Listener } from "./Listener";

interface Props {
  open: boolean;
  chapters: Chapter[];
  marker: Place;
  notes: Note[];
  chapterTitle: (chapter: number) => string;
  onOpen: (found: Found) => void;
  onOpenNote: (note: Note) => void;
}

const EVERYTHING: Place = { chapter: Infinity, offset: Infinity };

/** Finds words in what's been read, and in the reader's notes. */
export function SearchPanel({ open, chapters, marker, notes, chapterTitle, onOpen, onOpenNote }: Props) {
  const [query, setQuery] = useState("");
  const wanted = useDeferredValue(query);
  /** Whether the reader has asked to look past where they've read. */
  const [whole, setWhole] = useState(false);
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (open) box.current?.focus();
  }, [open]);
  const until = whole ? EVERYTHING : marker;
  const { found, more } = useMemo(() => search(chapters, wanted, until), [chapters, wanted, until]);
  const mine = useMemo(() => {
    const words = fold(wanted.trim()).text;
    return words ? notes.filter((n) => fold(n.text).text.includes(words)) : [];
  }, [notes, wanted]);
  const groups = useMemo(() => {
    const all = new Map<number, Found[]>();
    for (const f of found) all.set(f.chapter, [...(all.get(f.chapter) ?? []), f]);
    return [...all];
  }, [found]);
  const total = found.length + mine.length;

  return (
    <div>
      <label htmlFor="search-book" className="sr-only">
        Search this book
      </label>
      <Listener
        telling
        mood={!wanted.trim() ? "listening" : total === 0 ? "sorry" : "found"}
        says={
          !wanted.trim()
            ? "What are you looking for?"
            : total === 0
              ? `Nothing you’ve ${whole ? "got" : "read"} has that in it`
              : more
                ? `More than ${MOST_FOUND}! Here are the first`
                : `Found it ${total === 1 ? "once" : `${total} times`}`
        }
        beat={query.length}
      >
        <input
          id="search-book"
          ref={box}
          type="search"
          autoComplete="off"
          placeholder="A line, a name or something you wrote"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setWhole(false);
          }}
          className="block min-h-12 w-full rounded-[10px] bg-transparent px-3.5 outline-none placeholder:text-muted placeholder:opacity-100"
        />
      </Listener>

      {mine.length > 0 && (
        <section className="mt-4">
          <h2 className="mb-1 font-semibold text-muted">Your notes</h2>
          <ul className="-mx-2.5">
            {mine.map((note) => (
              <li key={note.id}>
                <button
                  className="block w-full rounded-lg px-2.5 py-2 text-left hover:bg-shell"
                  onClick={() => onOpenNote(note)}
                >
                  <span className="line-clamp-3">{note.text}</span>
                  {highlightsOf(note).length > 0 && (
                    <span className="mt-0.5 line-clamp-1 font-serif text-muted">“{note.quote}”</span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {groups.map(([chapter, all]) => (
        <section key={chapter} className="mt-4">
          <h2 className="mb-1 font-semibold text-muted">{chapterTitle(chapter)}</h2>
          <ul className="-mx-2.5">
            {all.map((f) => (
              <li key={f.start}>
                <button
                  className="block w-full rounded-lg px-2.5 py-2 text-left font-serif text-[17px] leading-normal hover:bg-shell"
                  onClick={() => onOpen(f)}
                >
                  {f.before}
                  <mark data-color="yellow" className="marked rounded-xs">
                    {f.match}
                  </mark>
                  {f.after}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}

      {wanted.trim() && !whole && (
        <div className="mt-6 border-t border-line pt-3 text-muted">
          <p>Only looks at what you’ve read, so nothing ahead is given away.</p>
          <button className="btn-text mt-0.5 min-h-11" onClick={() => setWhole(true)}>
            Search the whole book anyway
          </button>
        </div>
      )}
    </div>
  );
}
