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
import { addNote, db, saveReading } from "@/lib/db";
import { chapterNames } from "@/lib/chapter-names";
import { later, reached } from "@/lib/marker";
import { Pages } from "@/lib/pages";
import { offsetAt, type Passage, selectedPassage } from "@/lib/selection";
import { TEXT_SIZES } from "@/lib/settings";
import { highlightsOf, inBookOrder, noteAt, progress } from "@/lib/text";
import type { Book, Chapter, Note, Place } from "@/lib/types";
import { useGuide } from "@/lib/use-guide";
import { useSettings } from "@/lib/use-settings";
import { AskPanel } from "./AskPanel";
import { ChapterMenu } from "./ChapterMenu";
import { ChapterText } from "./ChapterText";
import { GoToPassage } from "./GoToPassage";
import { GuidePanel } from "./GuidePanel";
import { Leaves } from "./Leaves";
import { MarkerPanel } from "./MarkerPanel";
import { PhoneTabs } from "./PhoneTabs";
import { NotesPanel } from "./NotesPanel";
import { SelectionMenu } from "./SelectionMenu";
import { SettingsMenu } from "./SettingsMenu";
import { SidePanel, type Tab } from "./SidePanel";

const GAP = 64;

export function Reader({ book, chapters }: { book: Book; chapters: Chapter[] }) {
  const [place, setPlace] = useState<Place>(() => ({
    chapter: Math.min(book.place.chapter, chapters.length - 1),
    offset: book.place.offset,
  }));
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [laidOut, setLaidOut] = useState<Pages | null>(null);
  /** The end of the last page really read. */
  const [marker, setMarker] = useState<Place>(book.marker);
  /** Where you were before jumping elsewhere. Your saved place stays there until you return. */
  const [returnTo, setReturnTo] = useState<Place | null>(null);
  /** Whether that's because you read on somewhere else. */
  const [elsewhere, setElsewhere] = useState(false);
  const [tab, setTab] = useState<Tab | null>(null);
  const [passage, setPassage] = useState<(Passage & { chapter: number }) | null>(null);
  /** Selected text to ask about. */
  const [askAbout, setAskAbout] = useState<Passage | null>(null);
  /** A passage the reader has asked to see, waiting for a yes. */
  const [going, setGoing] = useState<(Place & { noteId?: string }) | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const frame = useRef<HTMLDivElement>(null);
  const flow = useRef<HTMLDivElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);

  const chapter = chapters[place.chapter]!;
  // Right after a change of chapter, the last measurements are for the wrong text.
  const pages = laidOut?.chapter === chapter ? laidOut : null;
  const saved = useLiveQuery(() => db.notes.where("bookId").equals(book.id).toArray(), [book.id]);
  const notes = useMemo(() => inBookOrder(saved ?? []), [saved]);
  const highlights = useMemo(
    () =>
      notes.flatMap((note) =>
        highlightsOf(note)
          .filter((h) => h.chapter === place.chapter)
          .map(({ start, end }) => ({ id: note.id, start, end })),
      ),
    [notes, place.chapter],
  );
  const settings = useSettings();
  const names = useMemo(
    () =>
      chapterNames(
        chapters.map((c) => c.title),
        book.title,
        marker.chapter,
        settings.numbers,
      ),
    [chapters, book.title, marker.chapter, settings.numbers],
  );
  const chapterTitle = (index: number) => names[index] ?? "";
  const guide = useGuide(book, chapters, marker);
  const textSize = TEXT_SIZES[settings.textSize];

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
      if (live && flow.current) setLaidOut(new Pages(flow.current, size.width + GAP, chapter));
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

  /** When this screen last saved your place, to tell its changes from another device's. */
  const savedAt = useRef(new Set([book.lastReadAt]));
  const save = useCallback(
    (change: { place?: Place; marker?: Place }) => {
      const now = Date.now();
      savedAt.current.add(now);
      saveReading(book.id, change, now).catch((e) => console.error("Could not save your place", e));
    },
    [book.id],
  );

  // Reading on somewhere else changes your place there, but never turns the page here by itself.
  const latest = useLiveQuery(() => db.books.get(book.id), [book.id]);
  useEffect(() => {
    if (!latest || savedAt.current.has(latest.lastReadAt)) return;
    savedAt.current.add(latest.lastReadAt);
    setMarker(latest.marker);
    setReturnTo(latest.place);
    setElsewhere(true);
  }, [latest]);

  /** Moves to a page as part of reading, rather than as a jump. */
  const go = useCallback(
    (next: Place) => {
      setPlace(next);
      if (!returnTo) save({ place: next });
    },
    [returnTo, save],
  );

  /** Moves elsewhere in the book, remembering where you were. */
  function jump(next: Place) {
    if (!returnTo) setElsewhere(false);
    setReturnTo(returnTo ?? place);
    setPlace(next);
  }

  /** Makes this page the one you're reading, wherever you came from. */
  function readFrom(next: Place, newMarker?: Place) {
    setReturnTo(null);
    setPlace(next);
    if (newMarker) setMarker(newMarker);
    save({ place: next, ...(newMarker && { marker: newMarker }) });
  }

  const page = pages?.pageOf(place.offset) ?? 0;
  const ahead = !reached(marker, place, book.chapterLengths);
  const markerHere =
    pages !== null && marker.chapter === place.chapter && pages.pageOf(Math.max(0, marker.offset - 1)) === page;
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

  // Reading on from the marker brings it to the end of the page. Pages can shift
  // while the book's font is still loading, so wait for that first.
  useEffect(() => {
    if (!pages || ahead || document.fonts.status !== "loaded") return;
    const end = { chapter: place.chapter, offset: pages.endOf(pages.pageOf(place.offset)) };
    if (later(marker, end) === marker) return;
    setMarker(end);
    save({ marker: end });
  }, [ahead, marker, pages, place, save]);

  // Turning pages back to where you were ends the detour.
  useEffect(() => {
    if (!pages || ahead || returnTo?.chapter !== place.chapter) return;
    if (pages.pageOf(returnTo.offset) !== pages.pageOf(place.offset)) return;
    setReturnTo(null);
    setPlace(returnTo);
  }, [ahead, pages, place, returnTo]);

  /** The selected text on this page. */
  const readPassage = useCallback(() => {
    if (!flow.current || !pages) return null;
    return selectedPassage(window.getSelection(), flow.current, chapter, pages.startOf(page), pages.endOf(page));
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
    if (!window.matchMedia("(min-width: 1024px)").matches) setTab(null);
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

  /** Shows a note's page, or the page of one of its other highlights. */
  function openNote(note: Note, at: { chapter: number; start: number } = note) {
    openPlace({ chapter: at.chapter, offset: at.start, noteId: note.id });
  }

  /** Shows a passage, asking first if it's on another page. */
  function openPlace(target: Place & { noteId?: string }) {
    const onThisPage = target.chapter === place.chapter && pages?.pageOf(target.offset) === page;
    if (!onThisPage) return setGoing(target);
    if (target.noteId) pointOut(target.noteId);
    showPage();
  }

  function goToPlace({ noteId, ...target }: Place & { noteId?: string }) {
    jump(target);
    setGoing(null);
    if (noteId) pointOut(noteId);
    showPage();
  }

  function onTextClick(event: MouseEvent) {
    if (!(event.target instanceof Element) || !event.target.closest("mark")) return;
    if (!flow.current || !window.getSelection()?.isCollapsed) return;
    const piece = event.target.closest("mark")!;
    const note = noteAt(highlights, offsetAt(flow.current, piece, 0));
    if (!note) return;
    setTab("notes");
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
    <div className="relative flex h-dvh flex-col bg-page">
      <header className="flex items-center justify-between gap-3 border-b border-line bg-panel px-4 py-2 sm:gap-4 sm:px-6">
        <div className="flex shrink-0 items-center gap-4 sm:min-w-0 sm:shrink">
          <Link href="/library" className="flex min-h-11 shrink-0 items-center font-semibold text-leaf hover:underline">
            Library
          </Link>
          <h1 className="hidden truncate font-semibold sm:block">{book.title}</h1>
        </div>
        <div className="flex min-w-0 items-center gap-1">
          <ChapterMenu
            titles={names}
            current={place.chapter}
            position={pages ? `Page ${page + 1} of ${pages.count}` : ""}
            marked={marker.chapter}
            onPick={(index) => {
              const next = { chapter: index, offset: 0 };
              // Starting the next chapter when you've finished this one is just reading on.
              if (index > marker.chapter && reached(marker, next, book.chapterLengths)) go(next);
              else jump(next);
            }}
          />
          <button
            className="btn-quiet shrink-0 max-sm:hidden"
            aria-expanded={tab === "guide"}
            onClick={() => setTab(tab === "guide" ? null : "guide")}
          >
            Guide
          </button>
          <button
            className="btn-quiet shrink-0 max-sm:hidden"
            aria-expanded={tab === "ask"}
            onClick={() => setTab(tab === "ask" ? null : "ask")}
          >
            Ask
          </button>
          <button
            className="btn-quiet shrink-0 max-sm:hidden"
            aria-expanded={tab === "notes"}
            onClick={() => setTab(tab === "notes" ? null : "notes")}
          >
            Notes
            {notes.length > 0 && <span className="ml-1.5 font-normal text-muted">{notes.length}</span>}
          </button>
          <SettingsMenu reading />
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <div className="relative isolate flex min-w-0 flex-1 flex-col">
          <Leaves column={690} quiet />
          {returnTo && (
            <div className="flex flex-wrap items-center justify-center gap-x-5 border-b border-line bg-notice px-4 py-1 text-center">
              <span>
                {elsewhere
                  ? "You’ve been reading this on another device."
                  : ahead
                    ? "You’ve skipped ahead, so this doesn’t count as read."
                    : "You’ve moved away from your place."}
              </span>
              <span className="flex gap-1">
                <button
                  className="min-h-11 rounded-lg px-3 font-semibold text-leaf hover:underline"
                  onClick={() => {
                    setPlace(returnTo);
                    setReturnTo(null);
                  }}
                >
                  {elsewhere ? "Go to that page" : "Return to your place"}
                </button>
                <button
                  className="min-h-11 rounded-lg px-3 hover:underline"
                  onClick={() =>
                    readFrom(place, ahead && pages ? { chapter: place.chapter, offset: pages.endOf(page) } : undefined)
                  }
                >
                  {ahead ? "I’ve read up to here" : "Read from here"}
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
            className="mx-auto flex w-full max-w-[688px] items-center justify-between gap-3 px-3 py-1 sm:px-6 sm:py-3"
          >
            <TurnButton label="Previous" disabled={atStart} onClick={() => turn(-1)} />
            <MarkerPanel
              chapterTitle={chapterTitle(marker.chapter)}
              percent={percent(progress(book.chapterLengths, marker))}
              onThisPage={markerHere}
              onGo={() => readFrom({ chapter: marker.chapter, offset: Math.max(0, marker.offset - 1) })}
              onMoveHere={() => {
                if (pages) readFrom(place, { chapter: place.chapter, offset: pages.endOf(page) });
              }}
            >
              {pages && (
                <>
                  Page {page + 1} of {pages.count}
                  <span className="hidden sm:inline"> in this chapter</span>
                  <span className="mx-1.5" aria-hidden>
                    ·
                  </span>
                  {percent(progress(book.chapterLengths, { chapter: place.chapter, offset: pages.endOf(page) }))}%
                  <span className="hidden sm:inline"> of book</span>
                </>
              )}
            </MarkerPanel>
            <TurnButton label="Next" disabled={atEnd} onClick={() => turn(1)} />
          </nav>
        </div>
        <SidePanel
          tab={tab}
          onTab={setTab}
          onClose={() => setTab(null)}
          guide={
            <GuidePanel
              state={guide}
              page={pages && { chapter: place.chapter, start: pages.startOf(page), end: pages.endOf(page) }}
              notes={notes}
              chapterTitle={chapterTitle}
              onOpenPlace={openPlace}
              onOpenNote={openNote}
            />
          }
          ask={
            <AskPanel
              open={tab === "ask"}
              book={book}
              chapters={chapters}
              marker={marker}
              guide={guide.guide}
              about={askAbout}
              onDropAbout={() => setAskAbout(null)}
              chapterTitle={chapterTitle}
              onOpenPlace={openPlace}
              onSaveNote={(text) =>
                addNote({
                  bookId: book.id,
                  chapter: place.chapter,
                  start: place.offset,
                  end: place.offset,
                  quote: "",
                  text,
                })
              }
            />
          }
          notes={
            <NotesPanel
              book={book}
              chapters={chapters}
              marker={marker}
              guide={guide.guide}
              onOpenPlace={openPlace}
              open={tab === "notes"}
              notes={notes}
              chapterTitle={chapterTitle}
              passage={passage}
              onDropPassage={() => setPassage(null)}
              onAdd={addFromPanel}
              onOpenNote={openNote}
              activeId={activeId}
            />
          }
        />
      </div>

      {/* Selecting text on a phone swaps the tabs for what can be done with it, in the same place. */}
      <div className="relative shrink-0">
        <PhoneTabs tab={tab} onTab={setTab} />
        <SelectionMenu
          frame={frame}
          read={readPassage}
          onHighlight={(picked) => void highlight(picked).catch(console.error)}
          onNote={(picked) => {
            setPassage({ ...picked, chapter: place.chapter });
            setTab("notes");
          }}
          onAsk={(picked) => {
            setAskAbout(picked);
            setTab("ask");
          }}
        />
      </div>
      {going && (
        <GoToPassage where={chapterTitle(going.chapter)} onGo={() => goToPlace(going)} onStay={() => setGoing(null)} />
      )}
    </div>
  );
}

/** Turns the page. Just an arrow on phones, where swiping does the same. */
function TurnButton({
  label,
  disabled,
  onClick,
}: {
  label: "Previous" | "Next";
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-ink disabled:opacity-35 sm:btn-plain"
      disabled={disabled}
      onClick={onClick}
    >
      <span className="max-sm:sr-only">{label}</span>
      <svg width="10" height="16" viewBox="0 0 10 16" fill="none" aria-hidden className="sm:hidden">
        <path
          d={label === "Next" ? "M1.5 1.5L8 8l-6.5 6.5" : "M8.5 1.5L2 8l6.5 6.5"}
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );
}

/** Never shows 100% until it really is. */
function percent(share: number): number {
  return share === 1 ? 100 : Math.min(99, Math.round(share * 100));
}
