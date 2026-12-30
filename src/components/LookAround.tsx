"use client";

import { type CSSProperties, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Pages } from "@/lib/pages";
import { chapterLength, slice } from "@/lib/text";
import type { Bookmark, Chapter, Note, Place } from "@/lib/types";
import { type ChapterExtras, ChapterText, type Highlight } from "./ChapterText";
import { useSome } from "./More";
import { Ribbon } from "./Ribbon";

/** How many bookmarks show before the rest are asked for. */
const MARKS_SHOWN = 5;

const GAP = 64;
/** How many pages on each side of the middle one are drawn. */
const AROUND = 5;

interface Props {
  chapters: Chapter[];
  lengths: number[];
  place: Place;
  marker: Place;
  highlights: Map<number, Highlight[]>;
  extras: Map<number, ChapterExtras>;
  notes: Note[];
  bookmarks: Bookmark[];
  /** The size of a page, to lay out others the same. */
  size: { width: number; height: number };
  style: CSSProperties;
  chapterTitle: (chapter: number) => string;
  chapterLabel: (chapter: number) => string;
  onGo: (place: Place) => void;
  onRemove: (bookmark: Bookmark) => void;
  onClose: () => void;
}

/** Other pages of the book in small, to look through without leaving the one being read. */
export function LookAround(props: Props) {
  const { chapters, lengths, place, marker, highlights, notes, bookmarks, size, style, onGo, onClose } = props;
  const [at, setAt] = useState<Place>(place);
  const [pages, setPages] = useState<{ chapter: number; starts: number[] } | null>(null);
  const probe = useRef<HTMLDivElement>(null);
  const strip = useRef<HTMLOListElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const chapter = chapters[at.chapter]!;
  const total = lengths.reduce((a, b) => a + b, 0);
  const before = useMemo(() => {
    let sum = 0;
    return lengths.map((length) => (sum += length) - length);
  }, [lengths]);
  const where = (p: Place) => (before[p.chapter]! + p.offset) / Math.max(1, total);

  // Small enough to see several, and to leave the page being read in view.
  const high = window.innerHeight < 700 ? 170 : 250;
  const scale = high / size.height;
  const wide = size.width * scale;

  useLayoutEffect(() => {
    const laid = new Pages(probe.current!, size.width + GAP, chapter);
    setPages({ chapter: at.chapter, starts: Array.from({ length: laid.count }, (_, i) => laid.startOf(i)) });
  }, [at.chapter, chapter, size.width]);
  const starts = pages?.chapter === at.chapter ? pages.starts : null;
  const current = starts
    ? Math.max(
        0,
        starts.findLastIndex((start) => start <= at.offset),
      )
    : 0;

  /** Whether the strip is being moved by hand, when it says where to be rather than the other way round. */
  const byHand = useRef(false);
  useLayoutEffect(() => {
    const el = strip.current;
    if (!starts || !el || byHand.current) return;
    const page = el.children[current] as HTMLElement | undefined;
    if (page) el.scrollLeft = page.offsetLeft - (el.clientWidth - page.offsetWidth) / 2;
  }, [current, starts]);

  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    sheet.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close.current();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  function slideTo(share: number) {
    const spot = Math.min(total - 1, Math.round(share * total));
    const index = Math.max(
      0,
      before.findLastIndex((start) => start <= spot),
    );
    byHand.current = false;
    setAt({ chapter: index, offset: spot - before[index]! });
  }
  const step = (by: number) => {
    const next = at.chapter + by;
    if (!chapters[next]) return;
    byHand.current = false;
    setAt({ chapter: next, offset: by < 0 ? Math.max(0, lengths[next]! - 1) : 0 });
  };
  const unread = (start: number) =>
    at.chapter > marker.chapter || (at.chapter === marker.chapter && start >= marker.offset && start > 0);
  const title = starts ? `${props.chapterLabel(at.chapter)}, page ${current + 1} of ${starts.length}` : "";
  const mine = [...bookmarks].sort((a, b) => a.chapter - b.chapter || a.offset - b.offset);
  const marks = useSome(mine, MARKS_SHOWN, "bookmarks");

  return (
    <div
      ref={sheet}
      role="dialog"
      aria-label="Look around the book"
      tabIndex={-1}
      className="look-around fixed inset-x-0 bottom-0 z-30 border-t border-edge bg-shell pt-3 pb-3 text-ink shadow-[0_-14px_40px_rgb(20_25_20/0.2)] outline-none"
    >
      {/* Laid out just as the book is, to find where its pages begin. */}
      <div aria-hidden className="pointer-events-none invisible absolute top-0 left-0 size-0 overflow-hidden">
        <div style={{ width: size.width }}>
          <div
            ref={probe}
            className="wrap-break-word"
            style={{ ...style, height: size.height, columnWidth: size.width, columnGap: GAP, columnFill: "auto" }}
          >
            <ChapterText chapter={chapter} notes={[]} extras={props.extras.get(at.chapter)} />
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between gap-3 px-4 sm:px-7">
        <h2 aria-live="polite" className="min-w-0 truncate font-semibold">
          {title}
        </h2>
        <button className="btn-main shrink-0" onClick={onClose}>
          Back to your page
        </button>
      </div>

      <ol
        ref={strip}
        className="mt-3 flex gap-4 overflow-x-auto overscroll-x-contain px-[calc(50vw-5rem)] pt-1 pb-3 [scrollbar-width:thin]"
        onPointerDown={() => (byHand.current = true)}
        onWheel={() => (byHand.current = true)}
        onTouchStart={() => (byHand.current = true)}
        onScroll={(e) => {
          const el = e.currentTarget;
          if (!byHand.current || !starts) return;
          const page = Math.round((el.scrollLeft / Math.max(1, el.scrollWidth - el.clientWidth)) * (starts.length - 1));
          if (page !== current) setAt({ chapter: at.chapter, offset: starts[page]! });
        }}
      >
        {starts?.map((start, i) => {
          const end = starts[i + 1] ?? lengths[at.chapter]!;
          const here = place.chapter === at.chapter && place.offset >= start && place.offset < Math.max(end, start + 1);
          const marked = mine.some((b) => b.chapter === at.chapter && b.offset >= start && b.offset < end);
          return (
            <li key={start} className="shrink-0" style={{ width: wide + 26 }}>
              <button
                aria-label={`Go to page ${i + 1}${here ? ", your page" : ""}${unread(start) ? ", not read yet" : ""}`}
                className={`relative block w-full overflow-hidden rounded-md bg-page text-left shadow-[0_4px_16px_rgb(20_25_20/0.14)] ${
                  i === current ? "outline-3 outline-leaf" : "outline-1 outline-line hover:outline-edge"
                }`}
                style={{ height: high + 26 }}
                onClick={() => onGo({ chapter: at.chapter, offset: start })}
              >
                {Math.abs(i - current) <= AROUND &&
                  (unread(start) ? (
                    <span className="grid h-full place-items-center px-3 text-center text-sm text-muted">
                      Not read yet
                    </span>
                  ) : (
                    <PagePreview
                      chapter={chapter}
                      from={start}
                      to={end}
                      highlights={highlights.get(at.chapter)}
                      extras={props.extras.get(at.chapter)}
                      width={size.width}
                      scale={scale}
                      style={style}
                    />
                  ))}
                {marked && (
                  <span className="absolute -top-px right-3 text-danger">
                    <Ribbon width={15} on />
                  </span>
                )}
              </button>
              <span
                className={`mt-1.5 block truncate text-center text-sm ${here ? "font-semibold text-leaf" : "text-muted"}`}
              >
                {here ? "Your page" : `Page ${i + 1}`}
              </span>
            </li>
          );
        })}
      </ol>

      <div className="mx-auto flex max-w-4xl items-center gap-2 px-3 sm:px-7">
        <button
          className="btn-text min-h-11 shrink-0 disabled:opacity-40"
          disabled={at.chapter === 0}
          onClick={() => step(-1)}
        >
          <span className="max-sm:hidden">Previous chapter</span>
          <span className="sm:hidden">Prev</span>
        </button>
        <div className="relative mx-2 min-w-0 flex-1">
          <div aria-hidden className="pointer-events-none absolute inset-x-[11px] inset-y-0">
            {notes
              .filter((n) => n.text && !n.loose)
              .map((n) => (
                <i
                  key={n.id}
                  className="absolute top-[29px] h-2 w-[3px] rounded-full bg-[#b98a00]"
                  style={{ left: `${where({ chapter: n.chapter, offset: n.start }) * 100}%` }}
                />
              ))}
            {mine.map((b) => (
              <i
                key={b.id}
                className="absolute top-[7px] h-2 w-[3px] rounded-full bg-danger"
                style={{ left: `${where(b) * 100}%` }}
              />
            ))}
          </div>
          <input
            type="range"
            aria-label="Place in the book"
            aria-valuetext={title}
            min={0}
            max={1000}
            value={Math.round(where({ chapter: at.chapter, offset: starts?.[current] ?? at.offset }) * 1000)}
            onChange={(e) => slideTo(Number(e.target.value) / 1000)}
            className="slider block w-full"
            style={{ "--filled": `${where(marker) * 100}%` } as CSSProperties}
          />
        </div>
        <button
          className="btn-text min-h-11 shrink-0 disabled:opacity-40"
          disabled={at.chapter >= chapters.length - 1}
          onClick={() => step(1)}
        >
          <span className="max-sm:hidden">Next chapter</span>
          <span className="sm:hidden">Next</span>
        </button>
      </div>

      <div className="mx-auto flex max-h-[30dvh] max-w-4xl flex-wrap items-center gap-2 overflow-y-auto px-4 [scrollbar-width:thin] sm:px-7">
        {mine.length === 0 ? (
          <p className="flex min-h-11 items-center gap-2 text-sm text-muted">
            <Ribbon width={11} on={false} />
            Press the ribbon at the top of a page to bookmark it.
          </p>
        ) : (
          <>
            {marks.shown.map((b) => (
              <span
                key={b.id}
                className="reveal flex shrink-0 items-center rounded-full border border-line bg-panel pr-1"
              >
                <button
                  className="flex min-h-10 max-w-60 items-center gap-2 rounded-full pr-1 pl-3 hover:underline"
                  onClick={() => onGo(b)}
                >
                  <span className="shrink-0 text-danger">
                    <Ribbon width={10} on />
                  </span>
                  <span className="truncate text-sm">
                    <span className="font-semibold">{props.chapterLabel(b.chapter)}</span> {b.quote}
                  </span>
                </button>
                <button
                  aria-label="Remove bookmark"
                  title="Remove bookmark"
                  className="on-hover grid size-8 place-items-center rounded-full text-muted hover:bg-shell hover:text-ink"
                  onClick={() => props.onRemove(b)}
                >
                  <svg width="10" height="10" viewBox="0 0 14 14" aria-hidden>
                    <path d="M2 2l10 10M12 2L2 12" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
                  </svg>
                </button>
              </span>
            ))}
            {marks.more}
          </>
        )}
      </div>
    </div>
  );
}

/** A page of the book, drawn at full size and then shrunk so that its lines break where they do in the book. */
function PagePreview({
  chapter,
  from,
  to,
  highlights = [],
  extras,
  width,
  scale,
  style,
}: {
  chapter: Chapter;
  from: number;
  to: number;
  highlights?: Highlight[];
  extras?: ChapterExtras;
  width: number;
  scale: number;
  style: CSSProperties;
}) {
  const [part, marks, beside] = useMemo(() => {
    const part = slice(chapter, from, to);
    const within = highlights
      .filter((h) => h.start < to && h.end > from)
      .map((h) => ({ ...h, start: Math.max(0, h.start - from), end: h.end - from }));
    const beside = extras && {
      pictures: extras.pictures
        .filter((p) => p.at >= from && (p.at < to || to === chapterLength(chapter)))
        .map((p) => ({ ...p, at: p.at - from })),
      footnotes: extras.footnotes
        .filter((f) => f.start >= from && f.end <= to)
        .map((f) => ({ ...f, start: f.start - from, end: f.end - from })),
    };
    return [part, within, beside];
  }, [chapter, extras, from, highlights, to]);
  return (
    <span
      inert
      className="pointer-events-none absolute top-3 left-3 block origin-top-left wrap-break-word"
      style={{ ...style, width, transform: `scale(${scale})` }}
    >
      <ChapterText chapter={part} notes={marks} extras={beside} />
    </span>
  );
}
