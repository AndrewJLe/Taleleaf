import { useEffect, useRef, useState } from "react";

/** How long someone has to take over a page before it counts as reading, in milliseconds. */
const LINGER = 8000;
/** About a page on screen, in characters. */
const PAGE = 1000;

/** Where the reader had got to at some moment, counted in characters from the start of the book. */
export interface Step {
  time: number;
  at: number;
}

/** Whether someone has spent long enough here to be reading, rather than scrolling or flicking through. */
export function isReading(trail: Step[], now: Step): boolean {
  const before = trail.findLast((step) => now.time - step.time >= LINGER);
  return before !== undefined && now.at - before.at <= PAGE;
}

/** Follows `here`, but only once the reader has slowed down to read. It's null until then. */
export function useReadingPace(here: number): [paced: number | null, catchUp: () => void] {
  const [paced, setPaced] = useState<number | null>(null);
  const latest = useRef(here);
  useEffect(() => {
    latest.current = here;
  }, [here]);
  useEffect(() => {
    let trail: Step[] = [];
    const timer = setInterval(() => {
      // Nobody reads a tab they can't see.
      if (document.hidden) {
        trail = [];
        return;
      }
      const now = { time: Date.now(), at: latest.current };
      trail = [...trail.filter((step) => now.time - step.time < 2 * LINGER), now];
      if (isReading(trail, now)) setPaced((old) => Math.max(old ?? 0, now.at));
    }, 1000);
    return () => clearInterval(timer);
  }, []);
  return [paced, () => setPaced((old) => Math.max(old ?? 0, here))];
}
