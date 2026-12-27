"use client";

import Link from "next/link";
import { type TouchEvent, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { savePlace } from "@/lib/db";
import { Pages } from "@/lib/pages";
import { TEXT_SIZES } from "@/lib/settings";
import { progress } from "@/lib/text";
import type { Book, Chapter, Place } from "@/lib/types";
import { useSettings } from "@/lib/use-settings";
import { ChapterText } from "./ChapterText";
import { DisplaySettings } from "./DisplaySettings";

const GAP = 64;

export function Reader({ book, chapters }: { book: Book; chapters: Chapter[] }) {
  const [place, setPlace] = useState<Place>(() => ({
    chapter: Math.min(book.place.chapter, chapters.length - 1),
    offset: book.place.offset,
  }));
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [pages, setPages] = useState<Pages | null>(null);
  const frame = useRef<HTMLDivElement>(null);
  const flow = useRef<HTMLDivElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);

  const chapter = chapters[place.chapter]!;
  const textSize = TEXT_SIZES[useSettings().textSize];

  useLayoutEffect(() => {
    const el = frame.current;
    if (!el) return;
    const measure = () => setSize({ width: el.clientWidth, height: el.clientHeight });
    measure();
    const watcher = new ResizeObserver(measure);
    watcher.observe(el);
    return () => watcher.disconnect();
  }, []);

  // Work out the pages again whenever the chapter, the space or the text size changes.
  useLayoutEffect(() => {
    if (!flow.current || size.width === 0) return;
    let live = true;
    const layOut = () => {
      if (live && flow.current) setPages(new Pages(flow.current, size.width + GAP, chapter));
    };
    layOut();
    if (document.fonts.status !== "loaded") void document.fonts.ready.then(layOut);
    return () => {
      live = false;
    };
  }, [chapter, size, textSize]);

  useEffect(() => {
    document.title = `${book.title} · TaleLeaf`;
  }, [book.title]);

  const go = useCallback(
    (next: Place) => {
      setPlace(next);
      savePlace(book.id, next).catch((e) => console.error("Could not save your place", e));
    },
    [book.id],
  );

  const page = pages?.pageOf(place.offset) ?? 0;
  const atStart = place.chapter === 0 && page === 0;
  const atEnd = place.chapter === chapters.length - 1 && pages !== null && page >= pages.count - 1;

  const turn = useCallback(
    (by: 1 | -1) => {
      if (!pages) return;
      const now = pages.pageOf(place.offset);
      const next = now + by;
      if (next >= 0 && next < pages.count) {
        go({ chapter: place.chapter, offset: pages.startOf(next) });
      } else if (by === 1 && place.chapter < chapters.length - 1) {
        go({ chapter: place.chapter + 1, offset: 0 });
      } else if (by === -1 && place.chapter > 0) {
        // Going back lands on the last page of the chapter before.
        const before = place.chapter - 1;
        go({ chapter: before, offset: Math.max(0, book.chapterLengths[before]! - 1) });
      }
    },
    [book.chapterLengths, chapters.length, go, pages, place],
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.target instanceof HTMLElement && event.target.closest("input, select, textarea, [popover]")) return;
      const onButton = event.target instanceof HTMLElement && event.target.closest("a, button");
      if (event.key === "ArrowRight" || event.key === "PageDown" || (event.key === " " && !event.shiftKey && !onButton)) {
        event.preventDefault();
        turn(1);
      } else if (event.key === "ArrowLeft" || event.key === "PageUp" || (event.key === " " && !onButton)) {
        event.preventDefault();
        turn(-1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [turn]);

  function onTouchEnd(event: TouchEvent) {
    const from = touch.current;
    const to = event.changedTouches[0];
    touch.current = null;
    if (!from || !to || !window.getSelection()?.isCollapsed) return;
    const x = to.clientX - from.x;
    if (Math.abs(x) > 50 && Math.abs(x) > 2 * Math.abs(to.clientY - from.y)) turn(x < 0 ? 1 : -1);
  }

  return (
    <div className="flex h-dvh flex-col bg-page">
      <header className="flex items-center justify-between gap-4 border-b border-line bg-panel px-4 py-2 sm:px-6">
        <div className="flex min-w-0 items-center gap-4">
          <Link href="/" className="flex min-h-11 items-center font-semibold text-leaf hover:underline">
            Library
          </Link>
          <h1 className="hidden truncate font-semibold sm:block">{book.title}</h1>
        </div>
        <div className="flex min-w-0 items-center gap-3">
          <select
            aria-label="Chapter"
            value={place.chapter}
            onChange={(e) => {
              go({ chapter: Number(e.target.value), offset: 0 });
              e.target.blur();
            }}
            className="min-h-11 min-w-0 max-w-[50vw] truncate rounded-lg border border-edge bg-panel px-3 sm:max-w-xs"
          >
            {chapters.map((c, i) => (
              <option key={i} value={i}>
                {c.title || `Section ${i + 1}`}
              </option>
            ))}
          </select>
          <DisplaySettings textSize />
        </div>
      </header>

      <main className="flex min-h-0 flex-1 justify-center px-6 pt-8 pb-2 sm:pt-12">
        <div
          ref={frame}
          className="h-full w-full max-w-[640px] overflow-clip"
          onTouchStart={(e) => {
            const t = e.touches.length === 1 ? e.touches[0] : undefined;
            touch.current = t ? { x: t.clientX, y: t.clientY } : null;
          }}
          onTouchEnd={onTouchEnd}
        >
          <div
            ref={flow}
            className="font-serif leading-[1.65] wrap-break-word"
            style={{
              fontSize: textSize,
              height: size.height || undefined,
              columnWidth: size.width || undefined,
              columnGap: GAP,
              columnFill: "auto",
              transform: `translateX(${-page * (size.width + GAP)}px)`,
              visibility: pages ? "visible" : "hidden",
            }}
          >
            <ChapterText chapter={chapter} />
          </div>
        </div>
      </main>

      <nav aria-label="Pages" className="mx-auto flex w-full max-w-[688px] items-center justify-between gap-3 px-6 py-3">
        <button className="btn-plain" disabled={atStart} onClick={() => turn(-1)}>
          Previous
        </button>
        <p className="text-center text-sm text-muted" aria-live="polite">
          {pages && (
            <>
              Page {page + 1} of {pages.count} in this chapter
              <span className="mx-1.5" aria-hidden>
                ·
              </span>
              {Math.round((atEnd ? 1 : progress(book.chapterLengths, place)) * 100)}% of book
            </>
          )}
        </p>
        <button className="btn-plain" disabled={atEnd} onClick={() => turn(1)}>
          Next
        </button>
      </nav>
    </div>
  );
}
