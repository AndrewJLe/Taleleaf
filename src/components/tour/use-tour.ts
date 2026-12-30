import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { type Reading, readPage, TOUR } from "./pages";

export const READINGS: Reading[] = TOUR.map(readPage);
const LAST = TOUR.length - 1;

/** How long a page takes to turn. The same as in tour.css. */
const TURN = 950;
/** How long someone has with a finished page before it turns. */
const DWELL = 3200;

/** Which thing on a page was learned: a fact, by its place in the list, or after them all, the story. */
export type Source = number;

interface At {
  page: number;
  /** How many words of the page have been read. */
  words: number;
  /** The page being turned to. */
  turning: number | null;
  /** Counts visits to pages, so that each starts afresh. */
  visit: number;
}

const calmQuery = "(prefers-reduced-motion: reduce)";
const learnedBy = (page: number, words: number) => READINGS[page]!.sources.findIndex((s) => s.last === words);

/** How long until the next word, given the one just read. */
function pause(page: number, words: number) {
  if (words === 0) return 450;
  if (words === READINGS[page]!.length) return DWELL;
  const paragraph = READINGS[page]!.paragraphs.find((p) => p.at(-1)!.n >= words)!;
  const piece = paragraph.find((p) => p.n === words)!;
  const word = piece.before + piece.text + piece.after;
  let time = 44 + word.length * 5;
  if (/[.!?]/.test(word)) time += 150;
  else if (/[,;]/.test(word)) time += 60;
  if (piece === paragraph.at(-1)) time += 180;
  // Time to follow what was learned across to the guide.
  if (learnedBy(page, words) >= 0) time += 650;
  return time;
}

/** Reads three pages, a word at a time, once they're on screen. It waits while `busy`. */
export function useTour(busy: boolean) {
  const book = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<At>({ page: 0, words: 0, turning: null, visit: 0 });
  const [running, setRunning] = useState(true);
  const [seen, setSeen] = useState(false);
  /** For people who'd rather nothing moved, pages are there at once. */
  const [calm, setCalm] = useState(false);

  useLayoutEffect(() => {
    const query = window.matchMedia(calmQuery);
    const check = () => {
      setCalm(query.matches);
      if (query.matches) setAt((a) => ({ ...a, words: READINGS[a.page]!.length, turning: null }));
    };
    check();
    query.addEventListener("change", check);
    return () => query.removeEventListener("change", check);
  }, []);

  useEffect(() => {
    let near = false;
    const check = () => setSeen(near && document.visibilityState === "visible");
    const watcher = new IntersectionObserver(
      ([entry]) => {
        near = entry!.isIntersecting;
        check();
      },
      { threshold: 0.12 },
    );
    watcher.observe(book.current!);
    document.addEventListener("visibilitychange", check);
    return () => {
      watcher.disconnect();
      document.removeEventListener("visibilitychange", check);
    };
  }, []);

  const read = at.turning === null && at.words === READINGS[at.page]!.length;
  /** Everything has been read, and the guide has had time to say so. */
  const [finished, setFinished] = useState(false);
  const ended = finished || (calm && at.page === LAST);

  const go = useCallback(
    (page: number) => {
      if (page < 0 || page > LAST) return;
      setFinished(false);
      setRunning(true);
      setAt((a) =>
        a.turning !== null
          ? a
          : calm
            ? { page, words: READINGS[page]!.length, turning: null, visit: a.visit + 1 }
            : page === a.page
              ? { page, words: 0, turning: null, visit: a.visit + 1 }
              : { ...a, turning: page },
      );
    },
    [calm],
  );

  useEffect(() => {
    if (at.turning === null) return;
    const page = at.turning;
    const timer = setTimeout(() => setAt((a) => ({ page, words: 0, turning: null, visit: a.visit + 1 })), TURN);
    return () => clearTimeout(timer);
  }, [at.turning]);

  useEffect(() => {
    if (calm || !running || !seen || busy || finished || at.turning !== null) return;
    // The headline goes first.
    const wait = at.visit === 0 && at.words === 0 ? 1500 : pause(at.page, at.words);
    const timer = setTimeout(() => {
      if (!read) setAt((a) => ({ ...a, words: a.words + 1 }));
      else if (at.page < LAST) go(at.page + 1);
      else setFinished(true);
    }, wait);
    return () => clearTimeout(timer);
  }, [at, busy, calm, finished, go, read, running, seen]);

  return {
    book,
    ...at,
    calm,
    ended,
    running,
    setRunning,
    go,
    /** What was learned from the last word read, if anything. */
    learned: calm || at.turning !== null || at.words === 0 ? null : nullIfNone(learnedBy(at.page, at.words)),
  };
}

const nullIfNone = (source: number): Source | null => (source < 0 ? null : source);
