"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useMemo, useRef, useState } from "react";
import type { z } from "zod";
import { askAi, type Task } from "./ai/ask-ai";
import { useConnection } from "./ai/connection";
import { AiError, type AiErrorCode } from "./ai/providers";
import { alone } from "./browser";
import { bestChain } from "./chain";
import { db } from "./db";
import { costOf, estimate, goalFor, GUIDE_VERSION, guideAt, isStory, type Stretch, stretchesOf } from "./guide";
import { add, readNext } from "./read-stretch";
import { useReadingPace } from "./pace";
import { isReadyMade } from "./sample";
import { problemWith } from "./storage";
import { chapterText } from "./text";
import type { Book, Chapter, GuidePart, Place } from "./types";

/** How near the reader gets to pages the guide hasn't read before it does, in characters. About 3 pages on screen. */
const AHEAD = 2500;
const NONE: GuidePart[] = [];

/**
 * Runs a book's story guide while the reader is open, and gives what may be shown so far. Each request is
 * paid for with the reader's key, so the guide only goes as far as they've agreed to, and only a few pages
 * ahead of where they're really reading.
 */
export function useGuide(book: Book, chapters: Chapter[], marker: Place) {
  const live = useLiveQuery(() => db.books.get(book.id), [book.id]);
  const on = live && (live.guideOn ?? false);
  const saved = useLiveQuery(() => db.guide.where("bookId").equals(book.id).toArray(), [book.id]);
  // When guides are made in a better way, a new one is read beside the old, which stays up until it's ready.
  const { fresh, old } = useMemo(() => {
    const all = saved ?? NONE;
    return {
      fresh: bestChain(all.filter((p) => p.version === GUIDE_VERSION)),
      old: all.filter((p) => p.version !== GUIDE_VERSION),
    };
  }, [saved]);
  const stretches = useMemo(() => stretchesOf(chapters), [chapters]);
  const connection = useConnection();
  const key = connection?.key ?? null;
  const [problem, setProblem] = useState<{ code: AiErrorCode | "full"; key: string | null } | null>(null);
  // A new key deserves a fresh try.
  const error = problem?.key === key ? problem.code : null;
  const [attempt, setAttempt] = useState(0);

  const position = useMemo(() => {
    let sum = 0;
    const starts = book.chapterLengths.map((length) => (sum += length) - length);
    return (chapter: number, offset: number) => (starts[chapter] ?? 0) + offset;
  }, [book.chapterLengths]);
  const here = position(marker.chapter, marker.offset);
  const needed = stretches.filter((s) => position(s.chapter, s.start) < here).length;
  const next = useMemo(() => goalFor(stretches, marker), [stretches, marker]);
  /** How many of those the AI would be asked about. */
  const unread = useMemo(
    () =>
      stretches
        .slice(fresh.length, next.count)
        .filter((s) => isStory(chapters[s.chapter]!, chapterText(chapters[s.chapter]!).slice(s.start, s.end))).length,
    [stretches, chapters, fresh.length, next.count],
  );
  const agreed = live?.guideTo?.version === GUIDE_VERSION ? live.guideTo.count : 0;
  const [paced, catchUp] = useReadingPace(here);
  const near = paced === null ? 0 : stretches.filter((s) => position(s.chapter, s.start) < paced + AHEAD).length;
  const wanted = Math.min(agreed, near);
  const latest = useRef(wanted);
  useEffect(() => {
    latest.current = wanted;
  }, [wanted]);

  // This stays on until the guide has caught up, so turning a page never cancels a request that's been paid for.
  const working = on === true && key !== null && saved !== undefined && fresh.length < wanted && error === null;
  useEffect(() => {
    if (!working) return;
    const stop = new AbortController();
    readAhead(book.id, chapters, stretches, latest, stop.signal).catch((reason: unknown) => {
      if (stop.signal.aborted) return;
      console.error("The story guide stopped", reason);
      setProblem({ code: problemWith(reason), key });
    });
    return () => stop.abort();
  }, [working, attempt, key, book.id, chapters, stretches]);

  const ready = saved !== undefined && old.length > 0 && fresh.length >= needed;
  useEffect(() => {
    if (ready) retire(book.id).catch((e) => console.error("Could not put away the old guide", e));
  }, [ready, book.id]);

  const parts = old.length > 0 && !ready ? old : fresh;
  const guide = useMemo(() => guideAt(parts, marker), [parts, marker]);
  return {
    on,
    /** Whether this is the guide that came with the sample book, which nobody has asked to carry on. */
    readyMade: live?.guideOn === undefined && isReadyMade(parts),
    /** Whether the marker is past the end of what the guide has read. */
    ended: fresh.length < needed,
    /** Whether it's on its way to the reader's place, as they've agreed. */
    catchingUp:
      on === true && key !== null && !error && fresh.length < agreed && (fresh.length < needed || parts.length === 0),
    /** What the reader is asked to agree to next. */
    offer: { ...next, cost: estimate(fresh, unread, connection?.price ?? [0, 0]) },
    connected: key !== null,
    guide,
    parts,
    /** Where the marker was when the book was opened, or null until the guide has loaded. */
    opened: saved === undefined || live === undefined ? null : book.marker,
    error: on ? error : null,
    /** How many stretches the guide has read of those needed to reach the marker. */
    progress: { done: Math.min(fresh.length, needed), needed: Math.max(1, needed) },
    /** Whether an older guide is showing while its replacement is made. */
    updating: old.length > 0 && !ready,
    cost: costOf([...fresh, ...old, ...(live?.guideSpent ? [{ tokens: live.guideSpent }] : [])]),
    async setOn(value: boolean) {
      setProblem(null);
      await db.books.update(book.id, { guideOn: value, ...(!value && { guideTo: undefined }) });
    },
    /** Agrees to what was offered. */
    async readOn() {
      setProblem(null);
      catchUp();
      await db.books.update(book.id, { guideOn: true, guideTo: { version: GUIDE_VERSION, count: next.count } });
    },
    retry() {
      setProblem(null);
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
  const read = async () => {
    while (!signal.aborted) {
      const all = await db.guide.where("bookId").equals(bookId).toArray();
      const parts = bestChain(all.filter((p) => p.version === GUIDE_VERSION));
      const index = parts.length;
      if (!stretches[index] || index >= wanted.current) {
        // Nothing left to do. This is stopped as soon as the screen catches up.
        await wait(500, signal);
        continue;
      }
      await store(await readNext(bookId, stretches, chapters, parts, (task, input) => ask(task, input, signal)));
    }
  };
  await alone(`guide:${bookId}`, read, signal);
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

/** Asks, waiting and trying again if the AI is busy. Free plans only allow so many requests a minute. */
async function ask<In, Out extends z.ZodType>(task: Task<In, Out>, input: In, signal: AbortSignal) {
  for (let tries = 1; ; tries++) {
    try {
      return await askAi(task, input, signal);
    } catch (error) {
      if (!(error instanceof AiError) || error.code !== "busy" || tries === 4) throw error;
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
