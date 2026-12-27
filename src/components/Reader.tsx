"use client";

import { useLiveQuery } from "dexie-react-hooks";
import Link from "next/link";
import {
  type MouseEvent,
  type TouchEvent,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { addNote, db, savePlace } from "@/lib/db";
import { Pages } from "@/lib/pages";
import { offsetAt, type Passage, selectedPassage } from "@/lib/selection";
import { TEXT_SIZES } from "@/lib/settings";
import { chapterLength, inBookOrder, noteAt, progress } from "@/lib/text";
import type { Book, Chapter, Note, Place } from "@/lib/types";
import { useSettings } from "@/lib/use-settings";
import { ChapterText } from "./ChapterText";
import { DisplaySettings } from "./DisplaySettings";
import { GoToPassage } from "./GoToPassage";
import { NotesPanel } from "./NotesPanel";
import { SelectionMenu } from "./SelectionMenu";

const GAP = 64;

export function Reader({ book, chapters }: { book: Book; chapters: Chapter[] }) {
  const [place, setPlace] = useState<Place>(() => ({
    chapter: Math.min(book.place.chapter, chapters.length - 1),
    offset: book.place.offset,
  }));
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [pages, setPages] = useState<Pages | null>(null);
  /** Where you were reading before you followed a note. Your saved place stays there until you return. */
  const [returnTo, setReturnTo] = useState<Place | null>(null);
  const [notesOpen, setNotesOpen] = useState(false);
  const [passage, setPassage] = useState<(Passage & { chapter: number }) | null>(null);
  const [going, setGoing] = useState<Note | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const frame = useRef<HTMLDivElement>(null);
  const flow = useRef<HTMLDivElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);

  const chapter = chapters[place.chapter]!;
  const saved = useLiveQuery(() => db.notes.where("bookId").equals(book.id).toArray(), [book.id]);
  const notes = useMemo(() => inBookOrder(saved ?? []), [saved]);
  const highlights = useMemo(() => notes.filter((n) => n.chapter === place.chapter && n.quote), [notes, place.chapter]);
  const chapterTitle = (index: number) => chapters[index]?.title || `Section ${index + 1}`;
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
      if (returnTo) return;
      savePlace(book.id, next).catch((e) => console.error("Could not save your place", e));
    },
    [book.id, returnTo],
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

  /** The selected text on this page. */
  const readPassage = useCallback(() => {
    if (!flow.current || !pages) return null;
    const to = page + 1 < pages.count ? pages.startOf(page + 1) : chapterLength(chapter);
    return selectedPassage(window.getSelection(), flow.current, chapter, pages.startOf(page), to);
  }, [chapter, page, pages]);

  /** Marks a note on the page and in the panel for a moment. */
  const pointOut = useCallback((id: string) => setActiveId(id), []);
  useEffect(() => {
    if (!activeId) return;
    const timer = setTimeout(() => setActiveId(null), 2500);
    return () => clearTimeout(timer);
  }, [activeId]);

  /** On small screens the panel covers the page, so close it to show the page again. */
  const showPage = () => {
    if (!window.matchMedia("(min-width: 1024px)").matches) setNotesOpen(false);
  };

  async function highlight(picked: Passage) {
    const same = highlights.find((n) => n.start === picked.start && n.end === picked.end);
    if (same) return pointOut(same.id);
    await addNote({ bookId: book.id, chapter: place.chapter, ...picked, text: "" });
  }

  async function addFromPanel(text: string) {
    const here = { chapter: place.chapter, start: place.offset, end: place.offset, quote: "" };
    await addNote({ bookId: book.id, ...(passage ?? here), text });
    if (passage) showPage();
    setPassage(null);
  }

  function openNote(note: Note) {
    const onThisPage = note.chapter === place.chapter && pages?.pageOf(note.start) === page;
    if (!onThisPage) return setGoing(note);
    pointOut(note.id);
    showPage();
  }

  function goToNote(note: Note) {
    setReturnTo(returnTo ?? place);
    setPlace({ chapter: note.chapter, offset: note.start });
    setGoing(null);
    pointOut(note.id);
    showPage();
  }

  function onTextClick(event: MouseEvent) {
    if (!(event.target instanceof Element) || !event.target.closest("mark")) return;
    if (!flow.current || !window.getSelection()?.isCollapsed) return;
    const piece = event.target.closest("mark")!;
    const note = noteAt(highlights, offsetAt(flow.current, piece, 0));
    if (!note) return;
    setNotesOpen(true);
    pointOut(note.id);
  }

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.target instanceof HTMLElement && event.target.closest("input, select, textarea, [popover], dialog"))
        return;
      const onButton = event.target instanceof HTMLElement && event.target.closest("a, button");
      // Shift and an arrow changes the selection.
      if (event.shiftKey && event.key.startsWith("Arrow")) return;
      if (
        event.key === "ArrowRight" ||
        event.key === "PageDown" ||
        (event.key === " " && !event.shiftKey && !onButton)
      ) {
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
      <header className="flex items-center justify-between gap-3 border-b border-line bg-panel px-4 py-2 sm:gap-4 sm:px-6">
        <div className="flex shrink-0 items-center gap-4 sm:min-w-0 sm:shrink">
          <Link href="/" className="flex min-h-11 shrink-0 items-center font-semibold text-leaf hover:underline">
            Library
          </Link>
          <h1 className="hidden truncate font-semibold sm:block">{book.title}</h1>
        </div>
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          <select
            aria-label="Chapter"
            value={place.chapter}
            onChange={(e) => {
              go({ chapter: Number(e.target.value), offset: 0 });
              e.target.blur();
            }}
            className="min-h-11 min-w-0 flex-1 truncate rounded-lg border border-edge bg-panel px-3 sm:max-w-xs"
          >
            {chapters.map((_, i) => (
              <option key={i} value={i}>
                {chapterTitle(i)}
              </option>
            ))}
          </select>
          <button
            className="btn-plain shrink-0 px-3.5"
            aria-expanded={notesOpen}
            onClick={() => setNotesOpen(!notesOpen)}
          >
            Notes
            {notes.length > 0 && <span className="ml-1.5 hidden font-normal text-muted sm:inline">{notes.length}</span>}
          </button>
          <DisplaySettings textSize />
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <div className="flex min-w-0 flex-1 flex-col">
          {returnTo && (
            <div className="flex flex-wrap items-center justify-center gap-x-5 border-b border-line bg-notice px-4 py-1 text-center">
              <span>You’re looking at a note’s passage.</span>
              <span className="flex gap-1">
                <button
                  className="min-h-11 rounded-lg px-3 font-semibold text-leaf hover:underline"
                  onClick={() => {
                    setPlace(returnTo);
                    setReturnTo(null);
                  }}
                >
                  Return to your place
                </button>
                <button
                  className="min-h-11 rounded-lg px-3 hover:underline"
                  onClick={() => {
                    setReturnTo(null);
                    savePlace(book.id, place).catch((e) => console.error("Could not save your place", e));
                  }}
                >
                  Read from here
                </button>
              </span>
            </div>
          )}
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
                onClick={onTextClick}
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
                <ChapterText chapter={chapter} notes={highlights} activeId={activeId} />
              </div>
            </div>
          </main>

          <nav
            aria-label="Pages"
            className="mx-auto flex w-full max-w-[688px] items-center justify-between gap-3 px-6 py-3"
          >
            <button className="btn-plain" disabled={atStart} onClick={() => turn(-1)}>
              Previous
            </button>
            <p className="text-center text-sm text-muted" aria-live="polite">
              {pages && (
                <>
                  Page {page + 1} of {pages.count}
                  <span className="hidden sm:inline"> in this chapter</span>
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
        <NotesPanel
          open={notesOpen}
          notes={notes}
          chapterTitle={chapterTitle}
          passage={passage}
          onDropPassage={() => setPassage(null)}
          onAdd={addFromPanel}
          onOpenNote={openNote}
          onClose={() => setNotesOpen(false)}
          activeId={activeId}
        />
      </div>

      <SelectionMenu
        frame={frame}
        read={readPassage}
        onHighlight={(picked) => void highlight(picked).catch(console.error)}
        onNote={(picked) => {
          setPassage({ ...picked, chapter: place.chapter });
          setNotesOpen(true);
        }}
      />
      {going && (
        <GoToPassage where={chapterTitle(going.chapter)} onGo={() => goToNote(going)} onStay={() => setGoing(null)} />
      )}
    </div>
  );
}
