"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useMemo, useRef, useState } from "react";
import { ClaudeError, type ClaudeErrorCode, request } from "./claude-client";
import { db } from "./db";
import { costOf, draft, GUIDE_VERSION, guideAt, type Join, knownFor, settle, type Stretch, stretchesOf } from "./guide";
import type { GuideAnswer, SameAnswer } from "./guide-schema";
import { problemWith } from "./storage";
import { chapterText } from "./text";
import type { Book, Chapter, GuidePart, Place, Tokens } from "./types";

/** How far past the marker to read, in characters. About 20 pages, so the guide is ready before you are. */
const AHEAD = 30_000;
const NONE: GuidePart[] = [];

/** Runs a book's story guide while the reader is open, and gives what may be shown so far. */
export function useGuide(book: Book, chapters: Chapter[], marker: Place) {
  const live = useLiveQuery(() => db.books.get(book.id), [book.id]);
  const on = live && (live.guideOn ?? false);
  const saved = useLiveQuery(() => db.guide.where("bookId").equals(book.id).toArray(), [book.id]);
  // When guides are made in a better way, a new one is read beside the old, which stays up until it's ready.
  const { fresh, old } = useMemo(() => {
    const all = saved ?? NONE;
    return {
      fresh: all.filter((p) => p.version === GUIDE_VERSION),
      old: all.filter((p) => p.version !== GUIDE_VERSION),
    };
  }, [saved]);
  const stretches = useMemo(() => stretchesOf(chapters), [chapters]);
  const [error, setError] = useState<ClaudeErrorCode | "full" | null>(null);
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
  const working = on === true && saved !== undefined && fresh.length < wanted && error === null;
  useEffect(() => {
    if (!working) return;
    const stop = new AbortController();
    readAhead(book.id, chapters, stretches, latest, stop.signal).catch((reason: unknown) => {
      if (stop.signal.aborted) return;
      console.error("The story guide stopped", reason);
      setError(problemWith(reason));
    });
    return () => stop.abort();
  }, [working, attempt, book.id, chapters, stretches]);

  const ready = saved !== undefined && old.length > 0 && fresh.length >= needed;
  useEffect(() => {
    if (ready) retire(book.id).catch((e) => console.error("Could not put away the old guide", e));
  }, [ready, book.id]);

  const parts = old.length > 0 && !ready ? old : fresh;
  const guide = useMemo(() => guideAt(parts, marker), [parts, marker]);
  return {
    on,
    guide,
    parts,
    error: on ? error : null,
    /** How many stretches the guide has read of those needed to reach the marker. */
    progress: { done: Math.min(fresh.length, needed), needed },
    /** Whether an older guide is showing while its replacement is made. */
    updating: old.length > 0 && !ready,
    cost: costOf([...fresh, ...old, ...(live?.guideSpent ? [{ tokens: live.guideSpent }] : [])]),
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
      const parts = (await db.guide.where("bookId").equals(bookId).toArray()).filter(
        (p) => p.version === GUIDE_VERSION,
      );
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
        await store(draft(blank, place, chapters, parts, { input: 0, output: 0 }).part);
        continue;
      }
      const { answer, tokens } = await ask<GuideAnswer>(
        "/api/guide",
        { passage, known: knownFor(parts, passage) },
        signal,
      );
      const { part, joins } = draft(answer ?? blank, place, chapters, parts, tokens);
      const proven: Join[] = [];
      for (const join of joins) {
        const second = await ask<SameAnswer>("/api/same", join.question, signal);
        if (second.answer?.same) proven.push(join);
        part.tokens = add(part.tokens, second.tokens);
      }
      await store({ ...settle(part, proven), ...(!answer && { skipped: true }) });
    }
  });
}

/** Saves a part, unless the book was removed in the meantime. */
async function store(part: GuidePart) {
  await db.transaction("rw", db.books, db.guide, async () => {
    if (await db.books.get(part.bookId)) await db.guide.put(part);
  });
}

/** Takes down guides made with older rules, keeping count of what they cost. */
async function retire(bookId: string) {
  await db.transaction("rw", db.books, db.guide, async () => {
    const old = (await db.guide.where("bookId").equals(bookId).toArray()).filter((p) => p.version !== GUIDE_VERSION);
    const spent = (await db.books.get(bookId))?.guideSpent ?? { input: 0, output: 0 };
    await db.books.update(bookId, { guideSpent: old.map((p) => p.tokens).reduce(add, spent) });
    await db.guide.bulkDelete(old.map((p) => p.id));
  });
}

function add(a: Tokens, b: Tokens): Tokens {
  return { input: a.input + b.input, output: a.output + b.output };
}

async function ask<T>(url: string, body: object, signal: AbortSignal) {
  for (let tries = 1; ; tries++) {
    try {
      return await request<T>(url, body, signal);
    } catch (error) {
      if (!(error instanceof ClaudeError) || error.code !== "busy" || tries === 3) throw error;
      await wait(tries * 15_000, signal);
    }
  }
}

function wait(ms: number, signal: AbortSignal) {
  return new Promise<void>((done) => {
    const timer = setTimeout(done, ms);
    signal.addEventListener("abort", () => (clearTimeout(timer), done()), { once: true });
  });
}
