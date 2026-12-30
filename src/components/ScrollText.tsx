"use client";

import {
  type CSSProperties,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  type RefObject,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import type { View } from "@/lib/marker";
import { boxAt } from "@/lib/pages";
import { chapterLength } from "@/lib/text";
import type { Chapter, Place } from "@/lib/types";
import { type ChapterExtras, ChapterText, type Highlight } from "./ChapterText";

/** How far down a line has to be to count as the first one on screen. */
const TOP = 28;
/** How long without movement counts as stopped, and how often to look while moving, in milliseconds. */
const STILL = 160;
const LOOK = 120;
/** Screens a second. Any faster and nobody is reading. */
const READING_SPEED = 0.8;
/** The furthest, in screens, that still counts as reading on from the last place. */
const NEAR = 1.5;

const NONE: Highlight[] = [];

interface Props {
  frame: RefObject<HTMLDivElement | null>;
  chapters: Chapter[];
  /** Where to be. It scrolls there when this isn't a place it reported itself. */
  place: Place;
  highlights: Map<number, Highlight[]>;
  extras: Map<number, ChapterExtras>;
  flash: { chapter: number; start: number; end: number } | null;
  /** Words to point out. */
  traced: { chapter: number; start: number; end: number } | null;
  style: CSSProperties;
  onPointerDown: (event: PointerEvent) => void;
  onClick: (event: MouseEvent) => void;
  /** Called on the way out with how far down the screen the place is. */
  onLeave: (top: number) => void;
  /**
   * Called at reading speed and whenever it stops. `near` is false after skipping past text, and
   * `moved` is false when the reader hasn't scrolled since being put in this place.
   */
  onView: (view: View, how: { near: boolean; still: boolean; moved: boolean }) => void;
  /** What goes beside the text, and moves with it. */
  children?: ReactNode;
}

/**
 * The book as one long scroll. Only the chapters around you are on the page: the next one is added
 * before you get to it, and the one before when you scroll up to it.
 */
export function ScrollText({
  frame,
  chapters,
  place,
  highlights,
  extras,
  flash,
  traced,
  style,
  onPointerDown,
  onClick,
  onLeave,
  onView,
  children,
}: Props) {
  const [range, setRange] = useState({ first: place.chapter, last: place.chapter });
  /** The last place reported, to tell it from being sent somewhere. */
  const reported = useRef<Place | null>(null);
  /** Where the first chapter was before adding one above it, to keep the text from jumping. */
  const hold = useRef<{ chapter: number; top: number } | null>(null);
  const content = useRef<HTMLDivElement>(null);
  const settledAt = useRef(0);
  /** Where it was last put, rather than scrolled to. */
  const putAt = useRef(0);
  const touching = useRef(false);

  const section = (chapter: number) => frame.current?.querySelector<HTMLElement>(`[data-chapter="${chapter}"]`) ?? null;

  function show(target: Place) {
    const box = frame.current;
    const el = section(target.chapter);
    const at = el && boxAt(el, target.offset);
    if (!box || !at) return;
    // Pages have the same space at the top, so switching between the two leaves the text where it is.
    const space = parseFloat(getComputedStyle(content.current!).paddingTop);
    box.scrollTop += at.top - box.getBoundingClientRect().top - space;
    settledAt.current = putAt.current = box.scrollTop;
  }

  /** The first and last text that's fully on screen. */
  function look(): View | null {
    const box = frame.current;
    if (!box?.clientHeight) return null;
    const { top, bottom } = box.getBoundingClientRect();
    /** The first character for which the test is true, going down the page. */
    const find = (test: (r: DOMRect) => boolean): Place | null => {
      for (let i = range.first; i <= range.last; i++) {
        const el = section(i)!;
        const length = chapterLength(chapters[i]!);
        const end = boxAt(el, Math.max(0, length - 1));
        if (!end || !test(end)) continue;
        let low = 0;
        let high = Math.max(0, length - 1);
        while (low < high) {
          const middle = (low + high) >> 1;
          const at = boxAt(el, middle);
          if (at && test(at)) high = middle;
          else low = middle + 1;
        }
        return { chapter: i, offset: low };
      }
      return null;
    };
    const finish = { chapter: range.last, offset: chapterLength(chapters[range.last]!) };
    const from = find((r) => r.top >= top + TOP - 4) ?? finish;
    let to = find((r) => r.bottom > bottom) ?? finish;
    // The start of a chapter that isn't on screen yet is the end of the one before.
    if (to.offset === 0 && to.chapter > range.first) {
      to = { chapter: to.chapter - 1, offset: chapterLength(chapters[to.chapter - 1]!) };
    }
    return { from, to };
  }

  function report(still: boolean) {
    const box = frame.current;
    // Text can shift while a font is loading.
    if (!box || document.fonts.status !== "loaded") return;
    const view = look();
    if (!view) return;
    const near = Math.abs(box.scrollTop - settledAt.current) <= NEAR * box.clientHeight;
    settledAt.current = box.scrollTop;
    // Being put somewhere isn't reading. Keeping the exact place then means nothing drifts, however often
    // the text changes shape or the reader goes back and forth between pages and scrolling.
    const moved = Math.abs(box.scrollTop - putAt.current) > 2;
    if (moved) {
      reported.current = view.from;
      putAt.current = -Infinity;
    }
    onView(view, { near, still, moved });
  }

  function extend(still: boolean) {
    const box = frame.current;
    if (!box) return;
    if (range.last < chapters.length - 1 && box.scrollHeight - box.scrollTop < 3 * box.clientHeight) {
      setRange({ ...range, last: range.last + 1 });
    } else if (still && !touching.current && range.first > 0 && box.scrollTop < 1.5 * box.clientHeight) {
      // Moving the page while it's still gliding would stop it dead.
      hold.current = { chapter: range.first, top: section(range.first)!.getBoundingClientRect().top };
      setRange({ ...range, first: range.first - 1 });
    }
  }

  // Goes where it's sent, and keeps still when a chapter is added above.
  useLayoutEffect(() => {
    const box = frame.current!;
    if (place !== reported.current) {
      hold.current = null;
      if (place.chapter < range.first || place.chapter > range.last) {
        setRange({ first: place.chapter, last: place.chapter });
        return;
      }
      show(place);
      reported.current = place;
    } else if (hold.current) {
      const moved = section(hold.current.chapter)!.getBoundingClientRect().top - hold.current.top;
      box.scrollTop += moved;
      settledAt.current += moved;
      putAt.current += moved;
      hold.current = null;
    }
    extend(false);
  });

  // Keeps your place when the text changes shape.
  useLayoutEffect(() => {
    if (reported.current) show(reported.current);
  }, [style]);

  function leave() {
    const at = reported.current;
    const el = at && section(at.chapter);
    const box = el && boxAt(el, at.offset);
    if (box) onLeave(box.top);
  }

  const latest = useRef({ report, extend, leave });
  useLayoutEffect(() => {
    latest.current = { report, extend, leave };
  });
  useLayoutEffect(() => () => latest.current.leave(), []);

  useEffect(() => {
    const box = frame.current!;
    let timer: ReturnType<typeof setTimeout>;
    let lookedAt = 0;
    let lookedFrom = 0;
    const stop = () => {
      latest.current.report(true);
      latest.current.extend(true);
    };
    const wait = () => {
      clearTimeout(timer);
      timer = setTimeout(stop, STILL);
    };
    const onScroll = () => {
      wait();
      const now = performance.now();
      if (now - lookedAt < LOOK) return;
      const screens = Math.abs(box.scrollTop - lookedFrom) / box.clientHeight;
      const speed = screens / ((now - lookedAt) / 1000);
      lookedAt = now;
      lookedFrom = box.scrollTop;
      latest.current.extend(false);
      if (speed < READING_SPEED) latest.current.report(false);
    };
    const refit = () => {
      if (reported.current) show(reported.current);
      wait();
    };
    const onTouch = (event: TouchEvent) => {
      touching.current = event.touches.length > 0;
      if (!touching.current) wait();
    };
    const resized = new ResizeObserver(refit);
    resized.observe(box);
    document.fonts.addEventListener("loadingdone", refit);
    box.addEventListener("scroll", onScroll, { passive: true });
    box.addEventListener("touchstart", onTouch, { passive: true });
    box.addEventListener("touchend", onTouch);
    box.addEventListener("touchcancel", onTouch);
    return () => {
      clearTimeout(timer);
      resized.disconnect();
      document.fonts.removeEventListener("loadingdone", refit);
      box.removeEventListener("scroll", onScroll);
      box.removeEventListener("touchstart", onTouch);
      box.removeEventListener("touchend", onTouch);
      box.removeEventListener("touchcancel", onTouch);
    };
  }, []);

  // After being sent somewhere, or a change of text, say what's on screen now.
  useEffect(() => {
    const timer = setTimeout(() => latest.current.report(true), STILL);
    return () => clearTimeout(timer);
  }, [place, style]);

  const shown = chapters.slice(range.first, range.last + 1);
  return (
    <main
      ref={frame}
      tabIndex={-1}
      onPointerDown={onPointerDown}
      onClick={onClick}
      className="relative min-h-0 flex-1 overflow-x-hidden overflow-y-auto touch-manipulation overscroll-contain px-6 outline-none [overflow-anchor:none]"
    >
      {children}
      <div ref={content} className="mx-auto max-w-(--column) pt-8 sm:pt-12 pb-[30dvh] wrap-break-word" style={style}>
        {shown.map((chapter, i) => {
          const index = range.first + i;
          return (
            <section key={index} data-chapter={index} className="mb-[4em] last:mb-0">
              <ChapterText
                extras={extras.get(index)}
                chapter={chapter}
                notes={highlights.get(index) ?? NONE}
                flash={flash?.chapter === index ? flash : null}
                traced={traced?.chapter === index ? traced : null}
              />
            </section>
          );
        })}
      </div>
    </main>
  );
}
