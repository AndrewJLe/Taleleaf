"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useMemo, useRef, useState } from "react";
import { db } from "./db";
import { guideAt, knownFor, type Stretch, stretchesOf, toPart } from "./guide";
import type { GuideErrorCode, GuideResponse } from "./guide-schema";
import { chapterText } from "./text";
import type { Book, Chapter, GuidePart, Place } from "./types";

/** How far past the marker to read, in characters. About 20 pages, so the guide is ready before you are. */
const AHEAD = 30_000;
const NONE: GuidePart[] = [];

/** Runs a book's story guide while the reader is open, and gives what may be shown so far. */
export function useGuide(book: Book, chapters: Chapter[], marker: Place) {
  const on = useLiveQuery(async () => (await db.books.get(book.id))?.guideOn ?? false, [book.id]);
  const saved = useLiveQuery(() => db.guide.where("bookId").equals(book.id).toArray(), [book.id]);
  const parts = saved ?? NONE;
  const stretches = useMemo(() => stretchesOf(chapters), [chapters]);
  const [error, setError] = useState<GuideErrorCode | null>(null);
  const [attempt, setAttempt] = useState(0);

  const position = useMemo(() => {
    let sum = 0;
    const starts = book.chapterLengths.map((length) => (sum += length) - length);
    return (chapter: number, offset: number) => (starts[chapter] ?? 0) + offset;
  }, [book.chapterLengths]);
  const here = position(marker.chapter, marker.offset);
  const count = (upTo: number) => stretches.filter((s) => position(s.chapter, s.start) < upTo).length;
  const needed = count(here);
  const wanted = count(here + AHEAD);

  const latest = useRef(wanted);
  useEffect(() => {
    latest.current = wanted;
  }, [wanted]);

  // This stays on until the guide has caught up, so turning a page never cancels a request that's been paid for.
  const working = on === true && saved !== undefined && parts.length < wanted && error === null;
  useEffect(() => {
    if (!working) return;
    const stop = new AbortController();
    readAhead(book.id, chapters, stretches, latest, stop.signal).catch((reason: unknown) => {
      if (stop.signal.aborted) return;
      console.error("The story guide stopped", reason);
      setError(reason instanceof GuideError ? reason.code : "failed");
    });
    return () => stop.abort();
  }, [working, attempt, book.id, chapters, stretches]);

  const guide = useMemo(() => guideAt(parts, marker), [parts, marker]);
  return {
    on,
    guide,
    parts,
    error: on ? error : null,
    /** How many stretches the guide has read of those needed to reach the marker. */
    progress: { done: Math.min(parts.length, needed), needed },
    async setOn(value: boolean) {
      setError(null);
      await db.books.update(book.id, { guideOn: value });
    },
    retry() {
      setError(null);
      setAttempt((n) => n + 1);
    },
  };
}

export type GuideState = ReturnType<typeof useGuide>;

class GuideError extends Error {
  constructor(readonly code: GuideErrorCode) {
    super(code);
  }
}

/** Reads stretches in order until stopped. Only one tab does this for a book at a time. */
async function readAhead(
  bookId: string,
  chapters: Chapter[],
  stretches: Stretch[],
  wanted: { current: number },
  signal: AbortSignal,
) {
  await navigator.locks.request(`guide:${bookId}`, { signal }, async () => {
    while (!signal.aborted) {
      const parts = await db.guide.where("bookId").equals(bookId).toArray();
      const index = parts.length;
      const stretch = stretches[index];
      if (!stretch || index >= wanted.current) {
        // Nothing left to do. This is stopped as soon as the screen catches up.
        await wait(500, signal);
        continue;
      }
      const passage = chapterText(chapters[stretch.chapter]!).slice(stretch.start, stretch.end);
      const place = { ...stretch, index, bookId };
      const blank = { entries: [], same: [], summary: "" };
      if (!passage.trim()) {
        await store(toPart(blank, place, chapters, parts, { input: 0, output: 0 }));
        continue;
      }
      const { answer, tokens } = await ask({ passage, known: knownFor(parts, passage) }, signal);
      const part = toPart(answer ?? blank, place, chapters, parts, tokens);
      await store(answer ? part : { ...part, skipped: true });
    }
  });
}

/** Saves a part, unless the book was removed in the meantime. */
async function store(part: GuidePart) {
  await db.transaction("rw", db.books, db.guide, async () => {
    if (await db.books.get(part.bookId)) await db.guide.put(part);
  });
}

async function ask(body: object, signal: AbortSignal) {
  for (let tries = 1; ; tries++) {
    const response = await fetch("/api/guide", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      signal,
    });
    const result = (await response.json()) as GuideResponse;
    if (!("error" in result)) return result;
    if (result.error !== "busy" || tries === 3) throw new GuideError(result.error);
    await wait(tries * 15_000, signal);
  }
}

function wait(ms: number, signal: AbortSignal) {
  return new Promise<void>((done) => {
    const timer = setTimeout(done, ms);
    signal.addEventListener("abort", () => (clearTimeout(timer), done()), { once: true });
  });
}
