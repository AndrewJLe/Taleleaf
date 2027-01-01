"use client";

import { useLiveQuery } from "dexie-react-hooks";
import Link from "next/link";
import {
  type CSSProperties,
  type MouseEvent,
  type PointerEvent,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { Color } from "@/lib/colors";
import { addNote, db, saveReading } from "@/lib/db";
import { mayDelete } from "@/lib/ask-first";
import { draftOf } from "@/lib/drafts";
import { linksOf } from "@/lib/note-link";
import { offerUndo } from "@/lib/undo";
import { chapterNames, storyChapters } from "@/lib/chapter-names";
import { titleOf } from "@/lib/books";
import { openGuesses, useGuesses } from "@/lib/guesses";
import { type GuideEntry, proofOf, savedName } from "@/lib/guide";
import { saveCard, useHeadlines } from "@/lib/headlines";
import { inView, later, reached, samePlace, type View } from "@/lib/marker";
import {
  arrive,
  isAhead,
  jumpTo,
  lingerOn,
  readElsewhere,
  readFrom,
  type Reading,
  scrollTo,
  settle,
  startReading,
  stepBack,
  stepTo,
  turnTo,
  uncovered,
} from "@/lib/reading";
import { nameAt, namedBy, namesOn } from "@/lib/named";
import { tagNote, untagNote } from "@/lib/note-tags";
import { boxAt, columnOf, FOLD, GAP, Pages, type Spread, spreadOf, startPageAt } from "@/lib/pages";
import { charNear, offsetAt, type Passage, type PlacedPassage, selectedPassage, within } from "@/lib/selection";
import { SAMPLE } from "@/lib/sample";
import { FONTS } from "@/lib/settings";
import {
  chapterLength,
  chapterText,
  highlightsOf,
  inBookOrder,
  noteAt,
  progress,
  reachesEnd,
  restOfSentence,
  sameWords,
  sentenceAround,
  wordAt,
} from "@/lib/text";
import { tagColor, tagging } from "@/lib/tag-color";
import { firstMention, shortName } from "@/lib/story";
import { assign, type Change, recolor, remove, removeHighlight, tuck } from "@/lib/tidy";
import type { Book, Chapter, Extras, Footnote, Note, Place, Source, Stamped } from "@/lib/types";
import { useBackStep } from "@/lib/use-back-step";
import type { Definition } from "@/lib/dictionary";
import { useExtras } from "@/lib/use-extras";
import { canListen, useListening } from "@/lib/use-listening";
import { useGuide } from "@/lib/use-guide";
import { newId } from "@/lib/browser";
import { recapOf, worthPausing } from "@/lib/recap";
import { timeFor, timeLeft, useReadingSpeed } from "@/lib/speed";
import { useNarrow } from "@/lib/use-narrow";
import { useEdgeTurn } from "@/lib/use-edge-turn";
import { usePageTouch } from "@/lib/use-page-touch";
import { useTouchSelect } from "@/lib/use-touch-select";
import { updateSettings, useSettings } from "@/lib/use-settings";
import { AskPanel } from "./AskPanel";
import { FootnoteBox, PictureDialog } from "./BookExtras";
import { ListenBar } from "./ListenBar";
import { CrossIcon, MarkerIcon } from "./icons";
import { NameCard } from "./NameCard";
import { NotebookScreen, type NotebookTab } from "./NotebookScreen";
import { ChapterMenu } from "./ChapterMenu";
import { ChapterPause } from "./ChapterPause";
import { type ChapterExtras, ChapterText, type Highlight } from "./ChapterText";
import { GoToPassage } from "./GoToPassage";
import { GuidePanel } from "./GuidePanel";
import { Grips } from "./Grips";
import { Guesses } from "./Guesses";
import { HeldMenu } from "./HeldMenu";
import type { Fact } from "./FactList";
import { Backdrop } from "./Backdrop";
import { LookAround } from "./LookAround";
import { Ribbon } from "./Ribbon";
import { type MenuSpot, spotBeside } from "./MarkMenu";
import { MarkerPanel } from "./MarkerPanel";
import { Picking } from "./Picking";
import { PhoneTabs, type Shown } from "./PhoneTabs";
import { NextChapter } from "./NextChapter";
import { NotesPanel } from "./NotesPanel";
import type { Drawer } from "./PassageDrawers";
import { ScrollText } from "./ScrollText";
import { CarryOn, SelectionMenu } from "./SelectionMenu";
import { ReadingSettings } from "./settings/ReadingSettings";
import { NotebookIcon, PeopleIcon } from "./icons";
import { LooksMenu } from "./LooksMenu";
import type { Written } from "./NoteForm";
import { DraftNotice, UndoNotice } from "./Notices";
import { SettingsMenu } from "./SettingsMenu";
import { type Beside, SideNotes } from "./SideNotes";
import { ReadingLedge, ReadingSpring } from "./ReadingSpring";
import { SearchPanel } from "./SearchPanel";
import { SidePanel, type Tab } from "./SidePanel";
import { AWAY, daysSince, StorySoFar } from "./StorySoFar";
import { TheEnd } from "./TheEnd";
import { BackArrow } from "./story/parts";
import { StoryScreen, type StoryStart } from "./story/StoryScreen";
import { UndoBar } from "./UndoBar";

/** How much of the screen, at each side, turns the page when touched. */
const EDGE = 0.28;
/** Closer to the side than this, that comes before a name that's there. */
const RIM = 0.1;
/** How long a page takes to turn, in milliseconds. */
const TURN = 320;
/** How long words stay lit after going to them. The same as in globals.css. */
const FLASH = 2600;
const EASE = "cubic-bezier(0.25, 0.7, 0.25, 1)";
/** How the bars come and go in focus mode. */
const BAR = "transition-[translate,opacity,visibility] duration-200 motion-reduce:transition-none";
const NO_HIGHLIGHTS: Highlight[] = [];
/** What's shown at once, and how tall it is. */
type Size = Spread & { height: number };
const UNMEASURED: Size = { across: 1, column: 0, width: 0, height: 0 };
const MARKER_TIP =
  "The last page you’ve read. It moves forward as you read. Flicking through pages, or jumping to a note, a name or another chapter, never moves it.";

export function Reader({ book, chapters, extras: found }: { book: Book; chapters: Chapter[]; extras?: Extras }) {
  const extras = useExtras(book.id, found);
  /** Where the reader is, what they've read, and the ways back. */
  const [reading, setReading] = useState<Reading<Stop>>(() =>
    startReading(
      { chapter: Math.min(book.place.chapter, chapters.length - 1), offset: book.place.offset },
      book.marker,
    ),
  );
  const { place, marker, returnTo, elsewhere, trail, shut } = reading;
  const lengths = book.chapterLengths;
  const [size, setSize] = useState(UNMEASURED);
  const [laidOut, setLaidOut] = useState<Pages | null>(null);
  /** What's on screen, when the book is one long scroll. */
  const [scrolled, setScrolled] = useState<View | null>(null);
  /** The end of what was on screen in the scroll that was just switched off. */
  const [lastSeen, setLastSeen] = useState<Place | null>(null);
  /** What was on screen last time it was drawn. */
  const onScreen = useRef<{ place: Place; view: View | null }>({ place, view: null });
  /** The place just drawn, for laying out its pages. */
  const placeNow = useRef(place);
  useLayoutEffect(() => {
    placeNow.current = place;
  });
  /** The page turn being animated. */
  const [turning, setTurning] = useState<{ by: 1 | -1; chapter: number } | null>(null);
  // Where there's room, the sample opens with its guide, to show what makes this more than a reader.
  const [tab, setTab] = useState<Tab | null>(() =>
    book.id === SAMPLE.id && book.lastReadAt === null && window.matchMedia("(min-width: 1024px)").matches
      ? "guide"
      : null,
  );
  /** What the People, Places and Story pages opened with, while they cover the book. */
  const [story, setStory] = useState<StoryStart | null>(null);
  const [notebook, setNotebook] = useState<NotebookTab | null>(null);
  /** Whether one of those is over the page. The menu stays above them. */
  const covered = story !== null || notebook !== null;
  /** What those pages are showing now, and its name. */
  const storyAt = useRef<{ showing: StoryStart; name: string } | null>(null);
  /** A question to start from in Ask. */
  const [question, setQuestion] = useState<{ text: string } | null>(null);
  /** Selected text to ask about. */
  const [askAbout, setAskAbout] = useState<Passage | null>(null);
  /** A passage the reader has asked to see, waiting for a yes. */
  const [going, setGoing] = useState<Target | null>(null);
  /** A note to change in the panel. */
  const [toEdit, setToEdit] = useState<{ id: string; ask: number } | null>(null);
  /** Words with a half-written note, which is opened again once they're on screen. */
  const [resuming, setResuming] = useState<Source | null>(null);
  /** A note to point out in the panel for a moment. */
  const [activeId, setActiveId] = useState<string | null>(null);
  /** Words that light up for a moment, after going to them. */
  const [flash, setFlash] = useState<{ chapter: number; start: number; end: number; id: number } | null>(null);
  /** The highlight whose menu is open, or the words that something was opened for. */
  const [held, setHeld] = useState<{
    noteId?: string;
    passage: Source;
    at: MenuSpot;
    /** Where the words are on a touch screen, when the menu has to keep off them. */
    words?: { top: number; bottom: number };
    drawer?: Drawer;
    who?: string;
    /** The words as they were picked with a finger, which can then be moved by their ends. */
    picked?: PlacedPassage;
  } | null>(null);
  /** Words whose passage carries on over the page, while its last word is being chosen. */
  const [unended, setUnended] = useState<PlacedPassage | null>(null);
  /** The last change made to a passage that can be undone, numbered so that each one starts afresh. */
  const [done, setDone] = useState<{ change: Change; id: number; about?: GuideEntry } | null>(null);
  const say = (change: Change, about?: GuideEntry) => setDone((old) => ({ change, id: (old?.id ?? 0) + 1, about }));
  const frame = useRef<HTMLDivElement>(null);
  const flow = useRef<HTMLDivElement>(null);
  /** Everything around the text that can be touched to turn pages, and what moves when they turn. */
  const area = useRef<HTMLElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  /** The chapter that a finger is pulling into view. */
  const [peek, setPeek] = useState<{ chapter: number; by: 1 | -1 } | null>(null);
  /** The text size to show while it's being pinched. */
  const [sizing, setSizing] = useState<{ size: number; over: boolean } | null>(null);
  /** The name that was tapped. */
  const [met, setMet] = useState<{ passage: Source; entries: GuideEntry[] } | null>(null);
  /** What's pressing the page, unless that press only closes something. */
  const press = useRef<string | null>(null);
  /** Whether the bars are showing, in focus mode. */
  const [bars, setBars] = useState(() => !startsBare());
  /** Says how to get the bars back, the first time they go. */
  const [hint, setHint] = useState<"new" | "showing" | "seen">(() => (startsBare() ? "showing" : "new"));

  const chapter = chapters[place.chapter]!;
  // Right after a change of chapter, the last measurements are for the wrong text.
  const pages = laidOut?.chapter === chapter ? laidOut : null;
  const saved = useLiveQuery(() => db.notes.where("bookId").equals(book.id).toArray(), [book.id]);
  const notes = useMemo(() => inBookOrder(saved ?? []), [saved]);
  /** Highlights by chapter. */
  const highlights = useMemo(() => {
    const all = new Map<number, Highlight[]>();
    for (const note of notes) {
      for (const { chapter, start, end, color } of highlightsOf(note)) {
        all.set(chapter, [...(all.get(chapter) ?? []), { id: note.id, start, end, color }]);
      }
    }
    return all;
  }, [notes]);
  const settings = useSettings();
  const phone = useNarrow(640);
  const scrolling = settings.layout === "scroll";
  // With a panel open there's nothing to focus on. On a phone it covers the page, which then keeps its shape.
  const focus = phone ? settings.phoneFocus : settings.focus && !tab && !covered;
  // Phones need the tabs to leave a panel.
  const hidden = focus && !bars && !tab && !covered;
  const overPage = tab !== null || covered;
  useEffect(() => {
    if (!phone || !overPage) return;
    // Back to reading.
    return () => setBars(false);
  }, [phone, overPage]);
  /** Reading on puts the bars away. */
  const hideBars = useCallback(() => {
    // An open menu would go with the bar it belongs to.
    if (!focus || document.querySelector(":popover-open")) return;
    setBars(false);
    setHint((now) => (now === "new" ? "showing" : now));
  }, [focus]);
  useEffect(() => {
    if (hint !== "showing") return;
    const timer = setTimeout(() => setHint("seen"), 3500);
    return () => clearTimeout(timer);
  }, [hint]);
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
  /** Only its number, if it has one. */
  const chapterLabel = (index: number) => shortName(chapterTitle(index));
  const made = useGuide(book, chapters, marker);
  // An AI is only ever given what the guide itself says.
  const guide = { ...made, guide: useHeadlines(made.guide, book.id, chapters, marker) };
  /** A picture being looked at closely, and a footnote being read. */
  const [picture, setPicture] = useState<ChapterExtras["pictures"][number] | null>(null);
  const [footnote, setFootnote] = useState<{ foot: Footnote; at: MenuSpot } | null>(null);
  const bookmarks = useLiveQuery(() => db.bookmarks.where("bookId").equals(book.id).toArray(), [book.id]);
  /** The size of a page, while other pages are being looked through. */
  const [looking, setLooking] = useState<{ width: number; height: number } | null>(null);
  /** How many days someone has been away. */
  const [away] = useState(() => daysSince(book.lastReadAt));
  /** Whether the story so far is showing, and whether that's because someone has come back. */
  const [recap, setRecap] = useState<"asked" | "back" | "done" | null>(null);
  const guesses = useGuesses(book.id);
  /** Counts the times someone has asked to write a guess. */
  const [guessing, setGuessing] = useState(0);
  /** Whether the book has just been finished. */
  const [ending, setEnding] = useState(false);
  /** Where the look back at a chapter is showing. It's over as soon as the place is any other, even the same spot. */
  const [pause, setPause] = useState<Place | null>(null);
  const paused = pause !== null && pause === place && !scrolling;
  const known = guide.opened !== null && guide.guide.story.length > 0;
  if (recap === null && away >= AWAY && known) setRecap("back");
  const { font, size: textSize, align, lineSpacing, paragraphSpacing, wordSpacing, letterSpacing, width } = settings;
  const textStyle = useMemo<CSSProperties>(
    () =>
      ({
        fontFamily: FONTS[font].family,
        fontSize: textSize,
        lineHeight: lineSpacing,
        wordSpacing: `${wordSpacing}em`,
        letterSpacing: `${letterSpacing}em`,
        textAlign: align,
        // Without hyphens, straight edges leave wide gaps between words.
        hyphens: align === "justify" ? "auto" : "manual",
        WebkitHyphens: align === "justify" ? "auto" : "manual",
        "--paragraph-gap": `${paragraphSpacing}em`,
        "--column": `${width}px`,
        // Leaves room on the page for a few lines beside a picture.
        "--picture": size.height ? `${Math.round(size.height * 0.72)}px` : undefined,
      }) as CSSProperties,
    [align, font, letterSpacing, lineSpacing, paragraphSpacing, size.height, textSize, width, wordSpacing],
  );

  const { twoPages } = settings;
  const fit = useCallback(() => {
    const el = frame.current;
    if (!el || !area.current) return;
    // The padding is the same on both sides.
    const room = area.current.clientWidth - 2 * parseFloat(getComputedStyle(area.current).paddingLeft);
    const next = { ...spreadOf(room, width, textSize, twoPages), height: el.clientHeight };
    setSize((old) =>
      old.column === next.column && old.across === next.across && old.height === next.height ? old : next,
    );
  }, [textSize, twoPages, width]);
  const latestFit = useRef(fit);
  useLayoutEffect(() => {
    latestFit.current = fit;
    if (!scrolling) fit();
  }, [fit, scrolling]);
  useLayoutEffect(() => {
    const el = frame.current;
    if (!el || !area.current || scrolling) return;
    const watcher = new ResizeObserver(() => latestFit.current());
    watcher.observe(el);
    watcher.observe(area.current);
    return () => {
      watcher.disconnect();
      // These pages are about to go. Measured again later, they'd say the whole chapter is on one page.
      setLaidOut(null);
      setSize(UNMEASURED);
      laidOutChapter.current = null;
      // The scroll starts with the page's first line.
      const { place, view } = onScreen.current;
      if (view && !samePlace(view.from, place)) setReading((r) => ({ ...r, place: view.from }));
    };
  }, [scrolling]);
  // The same goes for what the scroll last showed.
  useLayoutEffect(() => {
    if (!scrolling) return;
    return () => {
      setLastSeen(onScreen.current.view?.to ?? null);
      setScrolled(null);
    };
  }, [scrolling]);

  /** How far down the screen your place was in the scroll that was just switched off. */
  const leftAt = useRef<number | null>(null);
  /** The chapter last laid out, to tell a change of chapter from a change of shape. */
  const laidOutChapter = useRef<number | null>(null);
  // Work out the pages again whenever the chapter, the space or the look of the text changes. Unless you've
  // just turned to this chapter, a page then begins with the line you were on, so you never lose it.
  useLayoutEffect(() => {
    if (scrolling || !flow.current || size.width === 0) return;
    let live = true;
    const layOut = () => {
      const el = flow.current;
      if (!live || !el) return;
      const place = placeNow.current;
      const same = laidOutChapter.current === null || laidOutChapter.current === place.chapter;
      const last = place.offset >= chapterLength(chapter) - 1;
      const keep = same && !last ? place.offset : undefined;
      const step = size.column + GAP;
      const shifted = startPageAt(el, step, keep);
      // Of two pages, it's the one on the left that begins with it.
      const lead = size.across === 2 && keep !== undefined && columnOf(el, step, keep) % 2 === 1 ? 1 : 0;
      laidOutChapter.current = place.chapter;
      setLaidOut(new Pages(el, size.width + GAP, chapter, shifted, size.across, lead));

      // The line glides the last few pixels from where it was in the scroll.
      const from = leftAt.current;
      leftAt.current = null;
      const at = boxAt(el, place.offset);
      if (from === null || !at || calm()) return;
      frame.current?.animate([{ transform: `translateY(${from - at.top}px)` }, { transform: "none" }], {
        duration: 280,
        easing: EASE,
      });
    };
    layOut();
    if (document.fonts.status !== "loaded") void document.fonts.ready.then(layOut);
    return () => {
      live = false;
    };
  }, [chapter, scrolling, size, textStyle]);

  useEffect(() => {
    document.title = `${book.title} · TaleLeaf`;
  }, [book.title]);

  /** When this screen last saved your place, to tell its changes from another device's. */
  const savedAt = useRef(new Set([book.lastReadAt]));
  /** What was last saved. Saving it again would look like news to other devices. */
  const kept = useRef(reading.saved);
  const toKeep = reading.saved;
  useEffect(() => {
    const moved = !samePlace(toKeep.place, kept.current.place);
    const read = !samePlace(toKeep.marker, kept.current.marker);
    kept.current = toKeep;
    if (!moved && !read) return;
    // Always later than what's known, even if another device's clock runs ahead, as the latest reading counts.
    const now = Math.max(Date.now(), ...[...savedAt.current].map((at) => (at ?? 0) + 1));
    savedAt.current.add(now);
    saveReading(book.id, { ...(moved && { place: toKeep.place }), ...(read && { marker: toKeep.marker }) }, now).catch(
      (e) => console.error("Could not save your place", e),
    );
  }, [book.id, toKeep]);

  // Reading on somewhere else changes your place there, but never turns the page here by itself.
  const latest = useLiveQuery(() => db.books.get(book.id), [book.id]);
  useEffect(() => {
    if (!latest || savedAt.current.has(latest.lastReadAt)) return;
    savedAt.current.add(latest.lastReadAt);
    kept.current = { place: latest.place, marker: latest.marker };
    // Nothing to say if it's the same page.
    const { place, view } = onScreen.current;
    const here = samePlace(place, latest.place) || (view !== null && inView(view, latest.place));
    setReading((r) => readElsewhere(r, latest, here));
  }, [latest]);

  /** Where you are, for coming back to. */
  function here(): Stop {
    if (story && storyAt.current) return { place, story: storyAt.current.showing, name: storyAt.current.name };
    const chapter = chapterLabel(place.chapter);
    return { place, name: chapter, page: pages ? pages.numberOf(place.offset) : undefined };
  }

  /** Moves elsewhere in the book, remembering where you were. */
  function jump(next: Place) {
    setTurning(null);
    setReading(jumpTo(reading, next, here()));
  }

  /** Goes back to where you were before the last time you went somewhere. */
  function goBack() {
    const stop = trail.at(-1);
    if (!stop) return;
    setTurning(null);
    setFlash(null);
    setReading(stepBack);
    if (stop.story) setStory(stop.story);
  }
  useBackStep(trail.length > 0, covered, goBack);

  /** How wide everything being read is: a page, or two. */
  const across = scrolling ? width : size.width || width;
  const back = trail.at(-1);
  const ahead = isAhead(reading, lengths);
  const page = pages?.pageOf(place.offset) ?? 0;
  // The chapter's first page is shown as it should be, without the space that lined up a later one.
  useLayoutEffect(() => {
    if (!(pages?.shifted || pages?.lead) || page > 0 || !flow.current) return;
    startPageAt(flow.current, size.column + GAP);
    setLaidOut(new Pages(flow.current, size.width + GAP, chapter, false, size.across));
  }, [chapter, page, pages, size]);
  const view = useMemo<View | null>(() => {
    if (scrolling) return scrolled;
    if (!pages) return null;
    const { chapter } = place;
    const now = pages.pageOf(place.offset);
    return { from: { chapter, offset: pages.startOf(now) }, to: { chapter, offset: pages.endOf(now) } };
  }, [pages, place, scrolled, scrolling]);
  useLayoutEffect(() => {
    onScreen.current = { place, view };
  });
  const starts = useMemo(() => {
    let sum = 0;
    return book.chapterLengths.map((length) => (sum += length) - length);
  }, [book.chapterLengths]);
  // Only reading counts, and not going back over something or skipping ahead.
  const speed = useReadingSpeed(
    view && !ahead && !returnTo && !paused ? starts[view.from.chapter]! + view.from.offset : null,
  );
  const left = view && timeLeft(book.chapterLengths[view.from.chapter]! - view.from.offset, speed);
  const bookmark = view && bookmarks?.find((b) => inView(view, b));

  /** Adds a bookmark to the page, or takes it away. */
  async function flipBookmark() {
    if (bookmark) return db.bookmarks.delete(bookmark.id);
    if (!view) return;
    const { chapter, offset } = view.from;
    const quote = chapterText(chapters[chapter]!)
      .slice(offset, offset + 60)
      .replace(/\s+/g, " ")
      .trim();
    await db.bookmarks.add({ id: newId(), bookId: book.id, chapter, offset, quote, createdAt: Date.now() });
  }

  function listen() {
    if (listening.at) return listening.stop();
    // It reads the page that this is in front of.
    setPause(null);
    listening.start(view?.from ?? place);
  }

  /** Shows the pages around this one in small. */
  function lookAround() {
    const el = frame.current;
    if (!el) return;
    // A scroll has no pages, so there it's what fits on the screen.
    const wide = scrolling ? Math.min(width, el.clientWidth - 48) : size.column;
    setLooking({ width: wide, height: el.clientHeight - (scrolling ? 24 : 0) });
  }
  // A page holds a little less than the scroll did. Say where the rest went.
  const cutOff = !scrolling && lastSeen !== null && view !== null && later(lastSeen, view.to) !== view.to;
  useEffect(() => {
    if (scrolling || !lastSeen) return;
    const timer = setTimeout(() => setLastSeen(null), 4000);
    return () => clearTimeout(timer);
  }, [lastSeen, scrolling]);
  /** The last thing read, for going back to it. */
  const markerSpot = { chapter: marker.chapter, offset: Math.max(0, marker.offset - 1) };
  const onMarker = view !== null && inView(view, markerSpot);
  /** Whether this is the page being read. The marker only gets to the end of it after a moment. */
  const markerHere = onMarker || (view !== null && !ahead && later(marker, view.to) !== marker);
  /** The page the marker was last seen on. Its number is only known once it's been shown. */
  const [readPage, setReadPage] = useState<{ view: View; page: number } | null>(null);
  useEffect(() => {
    if (onMarker && view && pages) setReadPage({ view, page: pages.numberOf(Math.max(0, marker.offset - 1)) });
  }, [marker.offset, onMarker, pages, view]);
  const onReadPage = (at: Place) => readPage !== null && inView(readPage.view, at);
  /** Whether going back a step is the same as going on reading. */
  const backIsReading = back !== undefined && !back.story && onReadPage(back.place) && onReadPage(markerSpot);
  const strip = !shut && (returnTo !== null || back !== undefined);
  const lost = view !== null && !markerHere;
  const markerName = `${chapterLabel(markerSpot.chapter)}${
    onReadPage(markerSpot) && !scrolling ? `, page ${readPage!.page}` : ""
  }`;

  /** Goes to the last page that's been read, and leaves everything looked at since behind. */
  function continueReading() {
    setTurning(null);
    setFlash(null);
    setReading((r) => readFrom(r, markerSpot));
  }
  const atStart = place.chapter === 0 && page === 0;
  const atEnd = place.chapter === chapters.length - 1 && pages !== null && page >= pages.count - 1;

  const listening = useListening(chapters, (at) => {
    const start = { chapter: at.chapter, offset: at.start };
    // The page turns as soon as the voice gets to the next one.
    if (!view || !inView(view, start)) setReading((r) => turnTo(r, start, view, lengths));
  });
  const inStory = useMemo(
    () =>
      storyChapters(
        chapters.map((c) => c.title),
        book.chapterLengths,
      ),
    [chapters, book.chapterLengths],
  );
  const lookBack = useMemo(() => recapOf(guide.guide, notes, place.chapter), [guide.guide, notes, place.chapter]);
  /**
   * Whether turning this page leads to a look back. Only when a chapter is read for the first time, as anyone who has
   * read on, or is looking around, has been past here.
   */
  const pauses =
    settings.chapterPause &&
    !scrolling &&
    pages !== null &&
    page >= pages.count - 1 &&
    place.chapter < chapters.length - 1 &&
    !!inStory[place.chapter] &&
    marker.chapter === place.chapter &&
    !ahead &&
    !returnTo &&
    listening.at === null &&
    (worthPausing(lookBack) || guide.catchingUp);

  /** Turns past the last page. Skipping to it isn't finishing the book. */
  const finish = useCallback(() => {
    if (ahead || !view) return;
    // However quickly it was turned, so that it's saved before another book is opened.
    setReading((r) => settle(r, view, view, lengths));
    // Someone who was reading it again has now done so.
    if (latest?.finished === false) {
      db.books.update(book.id, { finished: undefined }).catch((e) => console.error("Could not finish the book", e));
    }
    openGuesses(book.id).catch((e) => console.error("Could not unseal the guesses", e));
    setEnding(true);
  }, [ahead, book.id, latest?.finished, lengths, view]);

  const turn = useCallback(
    (by: 1 | -1, slides = true) => {
      hideBars();
      setLastSeen(null);
      if (scrolling) {
        const el = frame.current;
        const over = scrolled?.to.chapter === chapters.length - 1 && scrolled.to.offset >= lengths.at(-1)!;
        if (by === 1 && over && el && el.scrollHeight - el.scrollTop - el.clientHeight < 2) return finish();
        el?.scrollBy({ top: by * 0.88 * el.clientHeight, behavior: calm() ? "auto" : "smooth" });
        return;
      }
      if (!pages) return;
      if (by === 1 && atEnd) return finish();
      setTurning(slides && settings.turnMotion && !calm() ? { by, chapter: place.chapter } : null);
      if (paused && by === -1) return setPause(null);
      if (pauses && !paused && by === 1 && view) {
        // The end of the chapter stays the last page, whatever happens to the size of the text.
        const end = { chapter: place.chapter, offset: Math.max(0, lengths[place.chapter]! - 1) };
        // However quickly it was turned, as what's said next is about all of it.
        setReading((r) => turnTo(settle(r, view, view, lengths), end, view, lengths));
        return setPause(end);
      }
      const go = (next: Place) => setReading((r) => turnTo(r, next, view, lengths));
      const now = pages.pageOf(place.offset);
      const next = now + by;
      if (next >= 0 && next < pages.count) {
        go({ chapter: place.chapter, offset: pages.startOf(next) });
      } else if (by === 1 && place.chapter < chapters.length - 1) {
        go({ chapter: place.chapter + 1, offset: 0 });
      } else if (by === -1 && place.chapter > 0) {
        // Going back lands on the last page of the chapter before.
        const before = place.chapter - 1;
        go({ chapter: before, offset: Math.max(0, lengths[before]! - 1) });
      }
    },
    [
      atEnd,
      chapters.length,
      finish,
      hideBars,
      lengths,
      paused,
      pauses,
      pages,
      place,
      scrolled,
      scrolling,
      settings.turnMotion,
      view,
    ],
  );

  /** Whether there's a page on that side, and gets it ready if it's in another chapter. */
  function pullPage(by: 1 | -1): boolean {
    if (!pages) return false;
    const next = page + by;
    // A look back counts as a page after the last one.
    const looksBack = paused ? by === -1 : by === 1 && pauses;
    if (looksBack || (next >= 0 && next < pages.count)) {
      setPeek(null);
      return true;
    }
    const beyond = place.chapter + by;
    setPeek(chapters[beyond] ? { chapter: beyond, by } : null);
    return !!chapters[beyond];
  }
  usePageTouch({
    area: scrolling ? frame : area,
    sheet,
    paged: !scrolling,
    follows: settings.turnMotion && !calm(),
    step: size.width + GAP,
    onPull: pullPage,
    onStay: () => setPeek(null),
    onTurn: (by, moved) => {
      setPeek(null);
      turn(by, !moved);
    },
    onBusy: () => {
      press.current = null;
      // Its words are about to move.
      setMet(null);
    },
    size: textSize,
    onSize: (size) => {
      setSizing({ size, over: false });
      updateSettings({ size });
    },
    onSized: () => setSizing((now) => now && { ...now, over: true }),
  });
  useEffect(() => {
    if (!sizing?.over) return;
    const timer = setTimeout(() => setSizing(null), 700);
    return () => clearTimeout(timer);
  }, [sizing]);

  // What's on screen counts as read once it's been there for a moment.
  useEffect(() => {
    if (!view) return;
    // Later pages don't stop it, as in a scroll the same words can be on screen all along.
    setTimeout(
      () => {
        // Pages can shift while the book's font is still loading.
        if (document.fonts.status !== "loaded") return;
        setReading((r) => settle(r, view, onScreen.current.view, lengths));
      },
      lingerOn(view, lengths),
    );
  }, [lengths, view]);

  /** Follows one long scroll. */
  function onView(now: View, how: { still: boolean; moved: boolean }) {
    setScrolled(now);
    setReading((r) => scrollTo(r, now, how, here(), lengths));
  }

  // Turning pages back to where you were ends the detour.
  useEffect(() => {
    if (!scrolling && view) setReading((r) => arrive(r, view, lengths));
  }, [lengths, reading, scrolling, view]);

  const edge = useEdgeTurn({
    area,
    flow,
    view: scrolling || paused || covered ? null : view,
    length: lengths[place.chapter]!,
    step: size.column + GAP,
    onTurn: turn,
  });
  const { carried } = edge;
  const touch = useTouchSelect({
    area,
    flow,
    view: scrolling || paused || covered ? null : view,
    text: useMemo(() => chapterText(chapter), [chapter]),
    step: size.column + GAP,
    picked: held?.picked ? held.passage : null,
    onTurn: turn,
    onStart: () => {
      press.current = null;
      setHeld(null);
      setMet(null);
      setFootnote(null);
      setUnended(null);
    },
    onPick: ({ start, end }) => {
      const box = frame.current?.getBoundingClientRect();
      if (!flow.current || !view || !box) return;
      const lines = [Math.max(start, view.from.offset), Math.min(end, view.to.offset) - 1]
        .map((at) => boxAt(flow.current!, at))
        .filter((r) => r !== null);
      const at = spotBeside(lines, box);
      const passage = { chapter: place.chapter, start, end, quote: chapterText(chapter).slice(start, end) };
      setHeld({
        passage,
        picked: passage,
        // Just after a turn, they're still on their way.
        at: at ?? null,
        // With room for the grips.
        words: { top: Math.min(...lines.map((r) => r.top)) - 24, bottom: Math.max(...lines.map((r) => r.bottom)) + 28 },
        ...(namedBy(guide.guide, passage.quote).length > 0 && { drawer: "who" as const }),
      });
    },
  });

  /** The selected text, kept to the pages that have been shown if there are pages. */
  const readPassage = useCallback(() => {
    const selection = window.getSelection();
    if (!selection?.rangeCount) return null;
    const start = selection.getRangeAt(0).startContainer;
    const el = chapterAround(start) ?? flow.current;
    if (!el || !frame.current?.contains(el)) return null;
    const index = Number(el.dataset.chapter);
    const text = chapters[index]!;
    const [from, to] = view && !scrolling ? within(view.from.offset, view.to.offset, carried.current) : [0, chapterLength(text)];
    const passage = selectedPassage(selection, el, text, from, to);
    return passage && { ...passage, chapter: index };
  }, [carried, chapters, scrolling, view]);

  /** Selected words with the rest of their sentence, if that's on the next page. */
  const carryOn = useCallback(
    (picked: PlacedPassage): PlacedPassage | null => {
      if (scrolling || view?.to.chapter !== picked.chapter) return null;
      const text = chapterText(chapters[picked.chapter]!);
      const end = restOfSentence(text, picked.start, picked.end, view.to.offset);
      return end === null ? null : { ...picked, end, quote: text.slice(picked.start, end) };
    },
    [chapters, scrolling, view],
  );

  /** Whether selected words could go on over the page. */
  const canKeepGoing = (picked: PlacedPassage) =>
    !scrolling &&
    view?.to.chapter === picked.chapter &&
    view.to.offset < lengths[picked.chapter]! &&
    reachesEnd(chapterText(chapters[picked.chapter]!), picked.end, view.to.offset);

  function keepGoing(picked: PlacedPassage) {
    setHeld(null);
    setUnended(picked);
    turn(1);
  }

  /** Ways to take in the next page too, for words picked with a finger. */
  function carryOnFrom(picked: PlacedPassage) {
    const longer = carryOn(picked);
    const further = canKeepGoing(picked);
    if (!longer && !further) return null;
    return (
      <CarryOn
        whole={longer && held?.passage.end === longer.end}
        onWhole={(on) => setHeld((now) => now && { ...now, passage: on && longer ? longer : picked })}
        onKeepGoing={further ? () => keepGoing(picked) : undefined}
      />
    );
  }

  /** Ends the passage that's being carried on with the word that was touched. Says no if there's none there. */
  function endAt(event: MouseEvent): boolean {
    const el = event.target instanceof Element && chapterAround(event.target);
    const box = frame.current?.getBoundingClientRect();
    if (!unended || !el || !box || Number(el.dataset.chapter) !== unended.chapter) return false;
    const { chapter } = unended;
    const at = charAt(el, event.clientX, event.clientY, lengths[chapter]!, scrolling ? Infinity : size.column + GAP);
    if (at === null) return false;
    const text = chapterText(chapters[chapter]!);
    const word = wordAt(text, at);
    const start = Math.min(unended.start, word.start);
    const end = word.start < unended.start ? unended.end : word.end;
    const lines = [boxAt(el, word.start), boxAt(el, word.end - 1)].filter((r) => r !== null);
    const spot = spotBeside(lines, box);
    if (spot === undefined) return false;
    setHeld({
      passage: { chapter, start, end, quote: text.slice(start, end) },
      at: spot,
      words: { top: Math.min(...lines.map((r) => r.top)), bottom: Math.max(...lines.map((r) => r.bottom)) },
    });
    return true;
  }
  const choosing = unended !== null;
  const choosingEnd = choosing && !held;
  useEffect(() => {
    if (!choosing) return;
    // Selecting something else is a new start.
    const onSelect = () => {
      if (!window.getSelection()?.isCollapsed) setUnended(null);
    };
    const onPress = (event: globalThis.MouseEvent) => {
      // A double click on the last word would select it.
      if (event.detail > 1) event.preventDefault();
    };
    document.addEventListener("selectionchange", onSelect);
    document.addEventListener("mousedown", onPress);
    return () => {
      document.removeEventListener("selectionchange", onSelect);
      document.removeEventListener("mousedown", onPress);
    };
  }, [choosing]);
  useEffect(() => {
    if (!choosingEnd) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setUnended(null);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [choosingEnd]);
  // A passage is always in one chapter.
  useEffect(() => setUnended(null), [place.chapter]);

  // A page that turns into another chapter comes in from the side, as there's nothing beside it to slide from.
  useLayoutEffect(() => {
    if (!turning) return;
    if (turning.chapter !== place.chapter) {
      frame.current?.animate(
        [
          { opacity: 0, transform: `translateX(${turning.by * 56}px)` },
          { opacity: 1, transform: "none" },
        ],
        { duration: TURN, easing: EASE },
      );
    }
    const timer = setTimeout(() => setTurning(null), TURN + 40);
    return () => clearTimeout(timer);
  }, [place.chapter, turning]);

  useEffect(() => {
    if (!activeId) return;
    const timer = setTimeout(() => setActiveId(null), 2500);
    return () => clearTimeout(timer);
  }, [activeId]);
  useEffect(() => {
    if (!flash) return;
    const timer = setTimeout(() => setFlash(null), FLASH);
    return () => clearTimeout(timer);
  }, [flash]);

  /** The words behind something in the guide that's being pointed at. */
  const [traced, setTraced] = useState<{ chapter: number; start: number; end: number } | null>(null);
  const trace = useCallback(
    (fact: (Stamped & { chapter: number }) | null) =>
      setTraced(fact && { chapter: fact.chapter, ...proofOf(fact, chapterText(chapters[fact.chapter]!)) }),
    [chapters],
  );
  // The controls for it are under the ending.
  const { stop: stopListening } = listening;
  const heard = ending && listening.at !== null;
  useEffect(() => {
    if (heard) stopListening();
  }, [heard, stopListening]);
  /** Words that something was opened for stand out too, as they're no longer selected. */
  const pointed =
    held && !held.noteId && !notes.some((n) => highlightsOf(n).some((h) => sameWords(h, held.passage)))
      ? held.passage
      : (met?.passage ?? (held ? null : unended) ?? resuming ?? traced ?? listening.at);
  // Reading on is enough to be done with it, even if nothing says the pointer has left.
  useEffect(() => {
    setTraced(null);
    setHeld(null);
    setMet(null);
  }, [place]);

  useEffect(() => {
    if (!resuming) return;
    let last = "";
    let tries = 0;
    const timer = setInterval(() => {
      const el = frame.current?.querySelector<HTMLElement>(`[data-chapter="${resuming.chapter}"]`);
      const box = frame.current?.getBoundingClientRect();
      const at = el && box && spotBeside(linesOf(el, resuming), box);
      const now = JSON.stringify(at);
      // The page may still be turning.
      if (at !== undefined && now === last) {
        setHeld({ passage: resuming, at, drawer: "note" });
        setResuming(null);
      } else if (++tries > 40) setResuming(null);
      last = now;
    }, 80);
    return () => clearInterval(timer);
  }, [resuming]);

  const dropDone = useCallback(() => setDone(null), []);

  /** On small screens the panel covers the page, so close it to show the page again. */
  const showPage = () => {
    if (!window.matchMedia("(min-width: 1024px)").matches) setTab(null);
  };

  async function highlight(picked: PlacedPassage, color: Color) {
    setUnended(null);
    const same = notes.find((note) => highlightsOf(note).some((h) => sameWords(h, picked)));
    if (same) await recolor(same, picked, color);
    else await addNote({ bookId: book.id, ...picked, color, text: "" });
  }

  /** Tags a passage. If it isn't highlighted yet, it then is, in the tag's colour. */
  async function tag(picked: Source, id: string) {
    setUnended(null);
    const note = heldNote ?? notes.find((n) => highlightsOf(n).some((h) => sameWords(h, picked)));
    if (note) await tagNote(note, id);
    else await addNote({ bookId: book.id, ...picked, color: tagColor(id), text: "", tags: [id] });
  }

  /** Runs a change to a highlight. Says no if the browser couldn't store it. */
  const keep = (change: () => Promise<unknown>) =>
    change().then(
      () => true,
      (e) => {
        console.error("Could not change a highlight", e);
        return false;
      },
    );

  /** The highlight whose menu is open, as it is now. */
  const heldNote = held
    ? held.noteId
      ? notes.find((n) => n.id === held.noteId)
      : // Words can be highlighted while a note on them is being written.
        notes.find((n) => highlightsOf(n).some((h) => sameWords(h, held.passage)))
    : undefined;
  const heldSource =
    held &&
    ((heldNote && highlightsOf(heldNote).find((h) => sameWords(h, held.passage))) ??
      (held.noteId ? undefined : held.passage));

  /** Who and what the page names. */
  const namesHere = (chapter: number) => {
    const text = chapterText(chapters[chapter]!);
    const from = view?.from.chapter === chapter ? view.from.offset : 0;
    const to = view?.to.chapter === chapter ? view.to.offset : text.length;
    return namesOn(guide.guide, text.slice(from, to));
  };

  async function assignTo(entry: GuideEntry, picked: Source) {
    setUnended(null);
    const note = heldNote ?? notes.find((n) => highlightsOf(n).some((h) => sameWords(h, picked)));
    say(await assign(book.id, picked, { kind: entry.kind, name: savedName(entry) }, note), entry);
  }

  /** Asks what a word means where it is, along with the sentence it's in. */
  function explain(word: string, { chapter, start, end }: Source) {
    setUnended(null);
    const text = chapterText(chapters[chapter]!);
    const limit = view?.to.chapter === chapter ? view.to.offset : text.length;
    const span = sentenceAround(text, start, end, limit);
    setAskAbout({ ...span, quote: text.slice(span.start, span.end) });
    setQuestion({ text: `What does “${word}” mean here?` });
    setTab("ask");
  }

  /** Keeps a word that was looked up, unless it's been kept already. */
  async function keepWord(definition: Definition, { chapter, start, end }: Source) {
    const known = await db.words.where("bookId").equals(book.id).toArray();
    const word = definition.form?.of ?? definition.word;
    if (known.some((w) => w.word === word)) return;
    const text = chapterText(chapters[chapter]!);
    const limit = view?.to.chapter === chapter ? view.to.offset : text.length;
    const span = sentenceAround(text, start, end, limit);
    await db.words.add({
      id: newId(),
      bookId: book.id,
      word,
      meaning: definition.senses[0]?.meanings[0] ?? "",
      sentence: text.slice(span.start, span.end),
      chapter,
      start,
      end,
      createdAt: Date.now(),
    });
  }

  const openProfile = (entry: GuideEntry) => {
    setNotebook(null);
    setStory({ tab: entry.kind === "character" ? "people" : "places", id: entry.id });
  };

  /** Back to the page, from whatever is over it. */
  function uncover() {
    setStory(null);
    setNotebook(null);
  }
  /** Opens a part of TaleLeaf from the menu, or closes it if it's what's showing. */
  function openPart(id: Part) {
    if (id === "world" || id === "notebook") {
      setNotebook(id === "notebook" && !notebook ? "notes" : null);
      setStory(id === "world" && !story ? { tab: "people" } : null);
      return;
    }
    setTab(!covered && tab === id ? null : id);
    uncover();
  }

  /** What to call the page being read. */
  const hereLabel = `${chapterLabel(place.chapter)}${!scrolling && pages ? `, page ${pages.numberOf(place.offset)}` : ""}`;

  async function addLoose({ text, tags, links }: Written) {
    const here = { chapter: place.chapter, start: place.offset, end: place.offset, quote: "" };
    await addNote({
      bookId: book.id,
      ...here,
      text,
      ...(tags.length > 0 && { tags }),
      ...linksOf(links),
    });
  }

  /** Keeps what was written about a passage, highlighting it if it wasn't already. */
  async function write(picked: Source, { text, tags }: Written) {
    setUnended(null);
    const note = heldNote ?? notes.find((n) => !n.text && highlightsOf(n).some((h) => sameWords(h, picked)));
    if (note) await db.notes.update(note.id, { text, ...tagging(note, tags), tucked: undefined });
    else {
      const fresh = { ...picked, bookId: book.id, text };
      await addNote({ ...fresh, ...tagging({ ...fresh, id: "", createdAt: 0 }, tags) });
    }
  }

  /** Takes a highlight off the page, or deletes a note without one. Asks first if words would go with it. */
  async function takeOff(note: Note, at: Source | null) {
    const others = highlightsOf(note).length > 1;
    if (!others && !(await mayDelete([note]))) return;
    await keep(async () => say(await (at ? removeHighlight(note, at) : remove([note]))));
  }

  /** Whether a note goes with the page on screen: its words are on it, or it was linked to it. */
  const isHere = (note: Note) => {
    if (!view || (note.loose && !note.quote)) return false;
    const spots = note.quote ? highlightsOf(note) : [note];
    return spots.some((s) => inView(view, { chapter: s.chapter, offset: s.start }));
  };

  /** Notes to show beside the text, each next to the first of its highlights that's there. */
  const beside = useMemo<Beside[]>(() => {
    if (!scrolling && !view) return [];
    const here = (s: Source) => scrolling || inView(view!, { chapter: s.chapter, offset: s.start });
    return notes
      .filter((note) => note.text)
      .flatMap((note) => {
        if (!note.quote) {
          // Linked to the page it was written on, so it goes at the top of that.
          const source = { chapter: note.chapter, start: note.start, end: note.end, quote: "" };
          return !note.loose && here(source) ? [{ note, source }] : [];
        }
        const first = new Map<number, Source>();
        for (const source of highlightsOf(note).filter(here)) {
          const other = first.get(source.chapter);
          if (!other || source.start < other.start) first.set(source.chapter, source);
        }
        return [...first.values()].map((source) => ({ note, source }));
      })
      .sort((a, b) => a.source.chapter - b.source.chapter || a.source.start - b.source.start);
  }, [notes, scrolling, view]);

  const sideNotes = (size.across === 2 ? (["left", "right"] as const) : ([undefined] as const)).map((side) => (
    <SideNotes
      key={side ?? "only"}
      side={side}
      items={beside}
      column={across}
      paged={!scrolling}
      layout={scrolling ? textStyle : pages}
      onTuck={(note, tucked) => void keep(() => tuck([note], tucked))}
      onTuckAll={(tucked) => void keep(() => tuck(notes, tucked))}
      onEdit={({ note, source }) => {
        if (!source.quote) {
          setToEdit((old) => ({ id: note.id, ask: (old?.ask ?? 0) + 1 }));
          setActiveId(note.id);
          return setTab("notes");
        }
        const el = frame.current?.querySelector<HTMLElement>(`[data-chapter="${source.chapter}"]`);
        const box = frame.current?.getBoundingClientRect();
        const at = el && box && spotBeside(linesOf(el, source), box);
        if (at !== undefined) setHeld({ noteId: note.id, passage: source, at, drawer: "note" });
      }}
      onDelete={({ note, source }) => void takeOff(note, source.quote ? source : null)}
    />
  ));

  /** Shows a note's page, or the page of one of its other highlights. One that goes with neither is in the panel. */
  function openNote(note: Note, at: Pick<Source, "chapter" | "start" | "end"> = note) {
    if (note.loose && !note.quote) {
      if (note.inChapter) return openPlace({ chapter: note.chapter, offset: 0, noteId: note.id });
      setActiveId(note.id);
      setNotebook(null);
      return setTab("notes");
    }
    openPlace({ chapter: at.chapter, offset: at.start, end: at.end, noteId: note.id });
  }

  /** Lights up the words that were asked for, and their note in the panel. */
  function pointOut({ chapter, offset, end = offset, noteId }: Target) {
    if (end > offset) setFlash((old) => ({ chapter, start: offset, end, id: (old?.id ?? 0) + 1 }));
    if (noteId) setActiveId(noteId);
  }

  /** Shows the words behind something the guide knows. */
  function openFact(fact: Fact) {
    const { start, end } = proofOf(fact, chapterText(chapters[fact.chapter]!));
    openPlace({ chapter: fact.chapter, offset: start, end });
  }

  /** Shows a passage, asking first if it's on another page. */
  function openPlace(target: Target) {
    if (!view || !inView(view, target)) return setGoing(target);
    setNotebook(null);
    pointOut(target);
    if (story) closeStory();
    showPage();
  }

  /** Leaves the People, Places and Story pages for this page, with a way back to them. */
  function closeStory() {
    setReading(uncovered(reading, here()));
    setStory(null);
  }

  function goToPlace(target: Target) {
    jump({ chapter: target.chapter, offset: target.offset });
    setGoing(null);
    setNotebook(null);
    setStory(null);
    pointOut(target);
    showPage();
  }

  /** Shows where someone or somewhere is first named. */
  function goToFirst(entry: GuideEntry) {
    const { chapter, start, end } = firstMention(entry, chapters, marker);
    const target = { chapter, offset: start, end };
    // The link already says where it goes, so there's nothing to ask.
    if (view && inView(view, target)) openPlace(target);
    else goToPlace(target);
  }

  function onPointerDown(event: PointerEvent) {
    if (isBeside(event)) return;
    const closing =
      held || met || footnote || !window.getSelection()?.isCollapsed || document.querySelector(":popover-open");
    press.current = closing ? null : event.pointerType;
  }

  /** Shows who a name belongs to, if that's what was touched. */
  function onName(event: MouseEvent): boolean {
    if (press.current !== "touch" || event.detail > 1 || !(event.target instanceof Element)) return false;
    const el = chapterAround(event.target);
    const { left, width } = event.currentTarget.getBoundingClientRect();
    const across = (event.clientX - left) / width;
    if (!el || (!scrolling && (across < RIM || across > 1 - RIM))) return false;
    const chapter = Number(el.dataset.chapter);
    const at = charAt(el, event.clientX, event.clientY, lengths[chapter]!, scrolling ? Infinity : size.column + GAP);
    if (at === null) return false;
    const text = chapterText(chapters[chapter]!);
    const name = nameAt(guide.guide, text, at);
    if (!name) return false;
    press.current = null;
    const { start, end, entries } = name;
    setMet({ passage: { chapter, start, end, quote: text.slice(start, end) }, entries });
    return true;
  }

  /** Where someone was last seen, as far as the reader knows. */
  function whereLast(entry: GuideEntry): string | null {
    const last = entry.seen.at(-1);
    const latest = Math.max(last?.chapter ?? -1, ...entry.deeds.keys());
    if (entry.kind !== "character" || entry.died !== undefined || latest < 0) return null;
    const where = last?.chapter === latest && guide.guide.places.find((p) => p.id === last.place)?.name;
    return where ? `${where}, ${chapterLabel(latest)}` : chapterLabel(latest);
  }

  /** Touching the sides turns the page. Anywhere else shows or hides the bars, in focus mode. */
  function onTap(event: MouseEvent) {
    const by = press.current;
    press.current = null;
    if (!by || event.detail > 1) return;
    if (by === "touch" && !scrolling) {
      const { left, width } = event.currentTarget.getBoundingClientRect();
      const at = (event.clientX - left) / width;
      if (at < EDGE) return turn(-1);
      if (at > 1 - EDGE) return turn(1);
    }
    if (!focus) return;
    if (bars) hideBars();
    else setBars(true);
  }

  function onTextClick(event: MouseEvent) {
    if (!(event.target instanceof Element) || isBeside(event) || !window.getSelection()?.isCollapsed) return;
    if (unended && endAt(event)) return;
    const pressed = event.target.closest<HTMLElement>("[data-picture], [data-foot]");
    const around = pressed && chapterAround(pressed);
    if (around && frame.current) {
      const beside = extras.get(Number(around.dataset.chapter));
      const { picture, foot } = pressed.dataset;
      if (picture) return setPicture(beside?.pictures.find((p) => p.id === picture) ?? null);
      const note = beside?.footnotes.find((f) => `${f.start}:${f.end}` === foot);
      const at = spotBeside([...pressed.getClientRects()], frame.current.getBoundingClientRect());
      if (note && at !== undefined) setFootnote({ foot: note, at });
      return;
    }
    if (!event.target.closest("mark")) return onName(event) ? undefined : onTap(event);
    const el = chapterAround(event.target);
    if (!el) return;
    const chapter = Number(el.dataset.chapter);
    const piece = event.target.closest("mark")!;
    const mark = noteAt(highlights.get(chapter) ?? [], offsetAt(el, piece, 0));
    const box = frame.current?.getBoundingClientRect();
    if (!mark || !box) return;
    const { start, end } = mark;
    const passage = { chapter, start, end, quote: chapterText(chapters[chapter]!).slice(start, end) };
    const at = spotBeside(linesOf(el, mark), box);
    if (at !== undefined) setHeld({ noteId: mark.id, passage, at });
  }

  useEffect(() => {
    if (covered) return;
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
      } else if (scrolling && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
        event.preventDefault();
        hideBars();
        frame.current?.scrollBy({ top: event.key === "ArrowDown" ? 72 : -72 });
      } else if (event.key === "ArrowLeft" || event.key === "PageUp" || (event.key === " " && !onButton)) {
        event.preventDefault();
        turn(-1);
      } else if (event.key.toLowerCase() === "f" && !event.repeat) {
        setBars(true);
        updateSettings(phone ? { phoneFocus: !settings.phoneFocus } : { focus: !settings.focus });
      } else if (event.key === "Escape") {
        setBars(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [hideBars, phone, scrolling, settings.focus, settings.phoneFocus, covered, turn]);

  return (
    <>
      <div
        // Exactly one screen. A scrollbar on the window would change the width that everything here is fitted to.
        className={`relative flex h-dvh flex-col overflow-clip bg-page ${covered ? "invisible" : ""}`}
      >
        {/* Tapping the page isn't something that a screen reader or a keyboard can do. */}
        {hidden && (
          <button
            className="sr-only focus-visible:not-sr-only focus-visible:absolute focus-visible:top-2 focus-visible:left-2 focus-visible:z-30 focus-visible:rounded-lg focus-visible:bg-leaf focus-visible:px-4 focus-visible:py-2 focus-visible:text-on-leaf"
            onClick={() => setBars(true)}
          >
            Show the menus
          </button>
        )}
        <header
          className={`flex shrink-0 items-center justify-between gap-2 border-b border-line bg-panel px-4 py-2 max-sm:pr-2 sm:gap-4 sm:pr-4 sm:pl-6 ${
            focus
              ? `absolute inset-x-0 top-0 z-20 ${BAR} ${hidden ? "invisible -translate-y-3 opacity-0" : "visible"}`
              : "visible"
          }`}
        >
          {/* The title gives way before the chapter does. */}
          <div className="flex shrink-0 items-center gap-4 md:min-w-24 md:shrink">
            <Link
              href="/library"
              className="flex min-h-11 shrink-0 items-center font-semibold text-leaf hover:underline"
            >
              <span className="max-[900px]:sr-only">My&nbsp;</span>Library
            </Link>
            <h1 className="hidden truncate font-semibold md:block">{titleOf(latest ?? book)}</h1>
          </div>
          <div className="flex min-w-0 items-center gap-1 md:shrink-0 max-[900px]:gap-0 max-[900px]:[&_.btn-quiet.w-11]:w-10 max-[900px]:[&_.btn-quiet.shrink-0]:px-1.5">
            <ChapterMenu
              titles={names}
              current={place.chapter}
              position={
                scrolling
                  ? `${percent(place.offset / Math.max(1, book.chapterLengths[place.chapter]!))}% through`
                  : pages
                    ? `${pages.label(page)} of ${pages.total}`
                    : ""
              }
              marked={marker.chapter}
              onPick={(index) => {
                const next = { chapter: index, offset: 0 };
                uncover();
                // Starting the next chapter when you've finished this one is just reading on.
                if (index > marker.chapter && reached(marker, next, book.chapterLengths)) {
                  setReading(stepTo(reading, next, here(), lengths));
                } else jump(next);
              }}
            />
            <Gap />
            <button
              aria-label="Story world"
              title="Characters, places and the story so far"
              aria-pressed={story !== null}
              className="btn-quiet shrink-0 gap-2 px-2.5 max-sm:hidden"
              onClick={() => openPart("world")}
            >
              <PeopleIcon />
              <span className="max-xl:hidden">Story world</span>
            </button>
            <button
              aria-label="Notebook"
              title="Every note and word you’ve kept"
              aria-pressed={notebook !== null}
              className="btn-quiet shrink-0 gap-2 px-2.5 max-sm:hidden"
              onClick={() => openPart("notebook")}
            >
              <NotebookIcon />
              <span className="max-xl:hidden">Notebook</span>
            </button>
            <Gap />
            {(["guide", "ask", "notes"] as const).map((id) => (
              <button
                key={id}
                className="btn-quiet shrink-0 px-2.5 max-sm:hidden"
                aria-pressed={!covered && tab === id}
                onClick={() => openPart(id)}
              >
                {{ guide: "Guide", ask: "Ask", notes: "Notes" }[id]}
              </button>
            ))}
            <Gap />
            <button
              className="btn-quiet w-11 shrink-0 px-0"
              aria-label="Search this book"
              title="Search this book"
              aria-pressed={!covered && tab === "search"}
              onClick={() => openPart("search")}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
                <path
                  d="M16.5 10.5a6 6 0 1 1-12 0 6 6 0 0 1 12 0zM15 15l5 5"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </svg>
            </button>
            <ListenButton className="max-sm:hidden" on={listening.at !== null} onClick={() => (uncover(), listen())} />
            <LooksMenu />
            <ReadingSettings />
            <SettingsMenu />
          </div>
        </header>

        <div className="flex min-h-0 flex-1">
          <div
            data-spring-box
            className="reading-area relative isolate flex min-w-0 flex-1 flex-col"
            onWheel={scrolling ? hideBars : undefined}
            onTouchMove={scrolling ? hideBars : undefined}
          >
            <Backdrop column={across + 50} quiet banded={phone} />
            <ReadingSpring
              covered={covered}
              // The controls at the bottom are wider than narrow text. In focus mode their bar passes behind him.
              column={Math.max(across, lost && !strip ? 900 : 720)}
              page={`${place.chapter}:${page}`}
            />
            {strip && (
              <div
                data-strip
                // Over the space above the text, so that the text itself never moves. A phone has no such space.
                // Slides out from under the top bar while that covers the page.
                className={`z-10 flex min-h-12 items-center gap-x-1 bg-note px-2 text-ink sm:min-h-11 sm:gap-x-2.5 sm:absolute sm:inset-x-0 sm:top-0 sm:px-6 ${
                  focus ? `${BAR} ${hidden ? "" : "translate-y-[61px]"}` : ""
                }`}
              >
                {back && !backIsReading && (
                  <button
                    className="inline-flex h-9.5 min-w-0 items-center gap-2.5 rounded-full border-[1.5px] border-leaf pr-4 pl-3.5 font-semibold text-leaf-strong hover:bg-panel sm:h-8.5"
                    onClick={goBack}
                  >
                    <BackArrow />
                    <span className="truncate">
                      <span className="max-sm:hidden">Back to </span>
                      {/* In a scroll there are no page numbers to tell two places in a chapter apart. */}
                      {scrolling && !back.story && back.place.chapter === place.chapter ? "where you were" : back.name}
                      {back.page && <span className="max-sm:hidden">, page {back.page}</span>}
                    </span>
                  </button>
                )}
                {elsewhere && returnTo ? (
                  <button
                    className="h-9.5 shrink-0 rounded-full bg-leaf px-4 font-semibold text-on-leaf hover:bg-leaf-strong sm:h-8.5"
                    onClick={() => {
                      setReading((r) => ({ ...r, place: returnTo, returnTo: null }));
                    }}
                  >
                    Go to that page
                  </button>
                ) : (
                  lost && (
                    <span className="has-tip relative shrink-0">
                      <button
                        className="inline-flex h-9.5 items-center gap-2.5 rounded-full bg-leaf pr-4 pl-3.5 font-semibold whitespace-nowrap text-on-leaf hover:bg-leaf-strong max-[389px]:px-3 max-[389px]:[&>svg]:hidden sm:h-8.5"
                        onClick={continueReading}
                      >
                        <MarkerIcon width={12} />
                        Continue reading<span className="-ml-2.5 max-md:hidden">: {markerName}</span>
                      </button>
                      <span role="tooltip" className="tip top-full left-0 mt-2">
                        {MARKER_TIP}
                      </span>
                    </span>
                  )
                )}
                {returnTo && (elsewhere || ahead) && (
                  <span className="ml-1.5 min-w-0 truncate max-lg:hidden">
                    {elsewhere
                      ? "You’ve been reading this on another device."
                      : "You’ve skipped ahead, so this doesn’t count as read."}
                  </span>
                )}
                {returnTo && (
                  <button
                    className={`ml-auto min-h-11 shrink-0 rounded-lg px-2 font-semibold hover:underline max-[389px]:px-1 ${back && !backIsReading ? "max-sm:hidden" : ""}`}
                    onClick={() => setReading((r) => readFrom(r, place, ahead && view ? view.to : undefined))}
                  >
                    {ahead ? "I’ve read up to here" : "Read from here"}
                  </button>
                )}
                <button
                  aria-label="Stay here"
                  title="Stay here"
                  className={`grid size-10 shrink-0 place-items-center rounded-lg hover:bg-page/50 ${returnTo ? "max-sm:ml-auto" : "ml-auto"}`}
                  onClick={() => setReading((r) => (r.returnTo ? { ...r, shut: true } : { ...r, trail: [] }))}
                >
                  <CrossIcon />
                </button>
              </div>
            )}
            {markerHere && !strip && !scrolling && !paused && (
              <div
                className={`has-tip absolute top-0 z-9 transition-[translate] motion-reduce:transition-none ${focus && !hidden ? "translate-y-[61px]" : ""}`}
                style={{ left: `max(8px, calc(50% - ${across / 2 + 40}px))` }}
              >
                <button
                  type="button"
                  popoverTarget="reading-marker"
                  className="flex items-start gap-2 px-1 pb-2 text-[15px] font-semibold text-leaf hover:underline"
                >
                  <span className="sm:hidden">
                    <MarkerIcon width={14} />
                  </span>
                  <span className="max-sm:hidden">
                    <MarkerIcon width={21} />
                  </span>
                  <span className="pt-1.5 max-sm:sr-only">Continue reading</span>
                </button>
                <span role="tooltip" className="tip top-full left-0">
                  {MARKER_TIP}
                </span>
              </div>
            )}
            {view && !paused && (
              <button
                aria-label={bookmark ? "Remove the bookmark from this page" : "Bookmark this page"}
                title={bookmark ? "Remove bookmark" : "Bookmark this page"}
                aria-pressed={!!bookmark}
                className={`absolute top-0 right-3 z-9 px-2.5 pb-3 transition-[color,translate] motion-reduce:transition-none sm:right-6 ${
                  bookmark ? "text-danger" : "text-muted hover:text-danger"
                } ${strip ? "translate-y-12 sm:translate-y-11" : ""} ${focus && !hidden ? "translate-y-[61px]" : ""}`}
                onClick={() => void keep(flipBookmark)}
              >
                <Ribbon width={20} on={!!bookmark} />
              </button>
            )}
            {scrolling ? (
              <ScrollText
                frame={frame}
                chapters={chapters}
                place={place}
                highlights={highlights}
                extras={extras}
                flash={flash}
                traced={pointed}
                style={textStyle}
                onPointerDown={onPointerDown}
                onClick={onTextClick}
                onLeave={(top) => {
                  leftAt.current = top;
                }}
                onView={onView}
                end={
                  <div className={`text-center font-sans text-base ${ahead ? "invisible" : ""}`}>
                    <button
                      className="btn-main px-6"
                      onClick={(e) => {
                        e.stopPropagation();
                        finish();
                      }}
                    >
                      Finish the book
                    </button>
                  </div>
                }
              >
                {sideNotes}
              </ScrollText>
            ) : (
              <main
                ref={area}
                className={`relative flex min-h-0 flex-1 touch-manipulation overflow-clip justify-center px-6 pt-8 sm:pt-12 ${focus ? "pb-6 sm:pb-10" : "pb-2"}`}
                onPointerDown={onPointerDown}
                onClick={onTextClick}
              >
                {!paused && sideNotes}
                <div
                  ref={frame}
                  // The page beside it can be seen all the way to a phone's edge.
                  className="h-full w-full overflow-clip max-sm:overflow-x-visible"
                  style={{ maxWidth: across }}
                >
                  <div ref={sheet} className="relative h-full">
                    <div
                      ref={flow}
                      data-chapter={place.chapter}
                      className="wrap-break-word"
                      style={{
                        ...textStyle,
                        height: size.height || undefined,
                        columnWidth: size.column || undefined,
                        columnGap: GAP,
                        columnRule: size.across === 2 ? FOLD : undefined,
                        columnFill: "auto",
                        transform: `translateX(${(pages?.lead ?? 0) * (size.column + GAP) - (page + (paused ? 1 : 0)) * (size.width + GAP)}px)`,
                        transition: turning?.chapter === place.chapter ? `transform ${TURN}ms ${EASE}` : undefined,
                        visibility: pages ? "visible" : "hidden",
                      }}
                    >
                      <ChapterText
                        chapter={chapter}
                        notes={highlights.get(place.chapter) ?? NO_HIGHLIGHTS}
                        flash={flash?.chapter === place.chapter ? flash : null}
                        traced={pointed?.chapter === place.chapter ? pointed : null}
                        extras={extras.get(place.chapter)}
                      />
                    </div>
                    {(pauses || paused) && (
                      // Ready beside the last page, for a finger to pull into view.
                      <section
                        aria-label={`Looking back at ${chapterLabel(place.chapter)}`}
                        inert={!paused}
                        className="absolute inset-y-0 w-full"
                        style={{
                          left: size.width + GAP,
                          transform: paused ? `translateX(${-(size.width + GAP)}px)` : undefined,
                          transition: turning?.chapter === place.chapter ? `transform ${TURN}ms ${EASE}` : undefined,
                        }}
                      >
                        <ChapterPause
                          key={place.chapter}
                          chapter={chapterLabel(place.chapter)}
                          next={
                            /^Chapter /.test(chapterLabel(place.chapter + 1)) ? chapterLabel(place.chapter + 1) : ""
                          }
                          time={timeFor(lengths[place.chapter + 1]!, speed)}
                          recap={lookBack}
                          behind={
                            guide.catchingUp
                              ? "The guide is still reading this chapter."
                              : guide.ended && lookBack.summary
                                ? "The guide hasn’t read to the end of this chapter."
                                : null
                          }
                          here={paused && !turning && !covered}
                          onOpenEntry={openProfile}
                          onPeople={() => setStory({ tab: "people" })}
                          onNotes={() => openPart("notebook")}
                          onGuess={() => {
                            setTab("notes");
                            setGuessing((n) => n + 1);
                          }}
                          onNext={() => turn(1)}
                        />
                      </section>
                    )}
                    {touch.picking && <Picking flow={flow} span={touch.picking} />}
                    {held?.picked && view && !turning && !covered && (
                      <Grips flow={flow} sheet={sheet} span={held.passage} view={view} />
                    )}
                    {peek && (
                      <NextChapter
                        key={peek.chapter}
                        chapter={chapters[peek.chapter]!}
                        by={peek.by}
                        notes={highlights.get(peek.chapter) ?? NO_HIGHLIGHTS}
                        extras={extras.get(peek.chapter)}
                        size={size}
                        style={textStyle}
                      />
                    )}
                  </div>
                </div>
              </main>
            )}

            {phone && (
              <ReadingLedge
                page={`${place.chapter}:${page}`}
                covered={covered}
                onPointerDown={onPointerDown}
                onClick={onTap}
              />
            )}

            {done && (
              <div
                role="status"
                className="absolute bottom-16 left-1/2 z-20 w-max max-w-[calc(100%-1.5rem)] -translate-x-1/2 sm:bottom-20"
              >
                <UndoBar
                  key={done.id}
                  change={done.change}
                  visible
                  save={keep}
                  onGone={dropDone}
                  onView={done.about && (() => openProfile(done.about!))}
                />
              </div>
            )}
            {listening.at && (
              // Over the tabs, while they cover the bottom of the page.
              <div
                className={`relative z-20 transition-[translate] motion-reduce:transition-none ${focus && !hidden ? "max-sm:-translate-y-14" : ""}`}
              >
                <ListenBar listening={listening} where={chapterLabel(listening.at.chapter)} />
              </div>
            )}
            {(edge.waiting ?? touch.waiting) && (
              <p
                role="status"
                className="edge-turn pointer-events-none absolute bottom-3 left-1/2 z-20 -translate-x-1/2 overflow-clip rounded-full bg-ink px-4 py-2 text-sm whitespace-nowrap text-page"
              >
                {(edge.waiting ?? touch.waiting) === 1 ? "Hold to turn the page" : "Hold to go back a page"}
              </p>
            )}
            {choosingEnd && !covered && (
              <div
                role="status"
                // A phone's goes over Spring, as the last word could be on any line of the page.
                className={`absolute left-1/2 z-20 flex w-max max-w-[calc(100%-1.5rem)] -translate-x-1/2 items-center gap-1 rounded-full bg-ink py-1 pr-1.5 pl-5 text-page shadow-lg sm:bottom-20 ${
                  hidden ? "bottom-[max(6px,env(safe-area-inset-bottom))]" : "bottom-16"
                }`}
              >
                <span className="pointer-coarse:hidden">Click the last word to highlight</span>
                <span className="pointer-fine:hidden">Tap the last word to highlight</span>
                <button
                  className="min-h-11 shrink-0 rounded-full px-3.5 font-semibold hover:underline"
                  onClick={() => setUnended(null)}
                >
                  Cancel
                </button>
              </div>
            )}
            {cutOff && (
              <p
                role="status"
                className="pointer-events-none absolute bottom-3 left-1/2 z-20 -translate-x-1/2 rounded-full bg-ink px-4 py-2 text-sm whitespace-nowrap text-page"
              >
                The last lines you saw are on the next page
              </p>
            )}
            <nav
              aria-label="Pages"
              // The controls for listening take its place.
              hidden={listening.at !== null}
              className={`mx-auto flex w-full items-center gap-3 px-3 py-1 [[hidden]]:hidden sm:px-6 sm:py-3 ${scrolling ? "justify-center" : "justify-between"} ${
                focus
                  ? `absolute inset-x-0 bottom-0 z-10 border-t border-line bg-panel max-sm:bottom-14 ${size.across === 2 ? "sm:px-[max(1.5rem,calc(50%-24rem))]" : "sm:px-[max(1.5rem,calc(50%-20rem))]"} ${BAR} ${hidden ? "invisible translate-y-3 opacity-0" : ""}`
                  : (lost && !strip) || size.across === 2
                    ? "max-w-[900px]"
                    : "max-w-[688px]"
              }`}
            >
              {!scrolling && <TurnButton label="Previous" disabled={atStart} onClick={() => turn(-1)} />}
              <MarkerPanel
                chapterTitle={chapterTitle(marker.chapter)}
                percent={percent(progress(book.chapterLengths, marker))}
                onThisPage={markerHere}
                onGo={continueReading}
                onMoveHere={() => {
                  if (view) setReading((r) => readFrom(r, place, view.to));
                }}
              >
                {scrolling && scrolled && (
                  <>
                    <span className="first-letter:capitalize">{left}</span>
                    <span className="hidden sm:inline"> in this chapter</span>
                    <span className="mx-1.5" aria-hidden>
                      ·
                    </span>
                    {percent(progress(book.chapterLengths, scrolled.to))}% of book
                  </>
                )}
                {pages && !scrolling && (
                  <>
                    <span className={lost ? "max-xl:hidden" : "max-sm:hidden"}>
                      {pages.label(page)} of {pages.total}
                      <span className="mx-1.5" aria-hidden>
                        ·
                      </span>
                    </span>
                    {left}
                    <span className="hidden sm:inline"> in chapter</span>
                    {/* A phone has no room for this beside the way back. */}
                    <span className={lost ? "max-sm:hidden" : ""}>
                      <span className="mx-1.5" aria-hidden>
                        ·
                      </span>
                      <span title="How far through the book you are">
                        {percent(progress(book.chapterLengths, { chapter: place.chapter, offset: pages.endOf(page) }))}%
                      </span>
                    </span>
                  </>
                )}
              </MarkerPanel>
              {lost && !strip && (
                <span className="has-tip relative shrink-0">
                  <button
                    aria-label="Continue reading"
                    className="btn-soft min-h-10 border-leaf px-3 text-[15px] text-leaf"
                    onClick={continueReading}
                  >
                    <MarkerIcon width={12} />
                    <span className="max-md:hidden">Continue reading</span>
                  </button>
                  <span role="tooltip" className="tip right-0 bottom-full mb-2">
                    {MARKER_TIP}
                  </span>
                </span>
              )}
              <button
                className="btn-soft min-h-10 shrink-0 px-3 text-[15px]"
                aria-label="Look around the book"
                title="Look through other pages and your bookmarks"
                onClick={lookAround}
              >
                <svg width="17" height="17" viewBox="0 0 18 18" fill="none" aria-hidden>
                  <path
                    d="M1.5 3h4v12h-4zM7 3h4v12H7zM12.5 3h4v12h-4z"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinejoin="round"
                  />
                </svg>
                <span className="max-sm:hidden">Look around</span>
              </button>
              <ListenButton className="sm:hidden" on={listening.at !== null} onClick={listen} />
              {!scrolling && (
                <TurnButton
                  label={atEnd && !ahead ? "Finish" : "Next"}
                  disabled={atEnd && ahead}
                  onClick={() => turn(1)}
                />
              )}
            </nav>
          </div>
          <SidePanel
            tab={tab}
            onClose={() => setTab(null)}
            content={{
              guide: (
                <GuidePanel
                  state={guide}
                  page={
                    view && {
                      chapter: view.from.chapter,
                      start: view.from.offset,
                      end:
                        view.to.chapter === view.from.chapter
                          ? view.to.offset
                          : book.chapterLengths[view.from.chapter]!,
                    }
                  }
                  notes={notes}
                  chapterTitle={chapterTitle}
                  here={view ? namesHere(view.from.chapter) : []}
                  onOpenNote={openNote}
                  onOpenFact={openFact}
                  onTrace={trace}
                  onOpenStory={(tab, id) => setStory({ tab, id })}
                  onRecap={() => setRecap("asked")}
                />
              ),
              ask: (
                <AskPanel
                  open={tab === "ask"}
                  book={book}
                  chapters={chapters}
                  marker={marker}
                  guide={made.guide}
                  about={askAbout}
                  start={question}
                  onDropAbout={() => setAskAbout(null)}
                  chapterTitle={chapterTitle}
                  onOpenPlace={openPlace}
                />
              ),
              notes: (
                <NotesPanel
                  book={book}
                  chapters={chapters}
                  marker={marker}
                  guide={made.guide}
                  onOpenPlace={openPlace}
                  open={tab === "notes"}
                  notes={notes}
                  chapterTitle={chapterTitle}
                  onAdd={addLoose}
                  place={place}
                  isHere={isHere}
                  hereLabel={hereLabel}
                  toEdit={toEdit}
                  onOpenNote={openNote}
                  activeId={activeId}
                  guesses={
                    <Guesses
                      book={latest ?? book}
                      guesses={guesses}
                      place={place}
                      asked={guessing}
                      chapterTitle={chapterTitle}
                    />
                  }
                  onNotebook={() => setNotebook("notes")}
                />
              ),
              search: (
                <SearchPanel
                  open={tab === "search"}
                  chapters={chapters}
                  marker={marker}
                  notes={notes}
                  chapterTitle={chapterTitle}
                  onOpen={({ chapter, start, end }) => {
                    // Choosing a match already says to go there.
                    const target = { chapter, offset: start, end };
                    if (view && inView(view, target)) openPlace(target);
                    else goToPlace(target);
                  }}
                  onOpenNote={openNote}
                />
              ),
            }}
          />
        </div>

        {/* Selecting text on a phone swaps the tabs for what can be done with it, in the same place. */}
        <div
          className={
            focus
              ? "pointer-events-none absolute inset-x-0 bottom-0 z-20 h-14 *:pointer-events-auto"
              : "relative shrink-0"
          }
        >
          <PhoneTabs
            on={story ? "world" : notebook ? "notebook" : tab}
            onPick={openPart}
            className={focus ? `${BAR} ${hidden ? "invisible translate-y-3 opacity-0" : "visible"}` : "visible"}
          />
          <SelectionMenu
            bookId={book.id}
            frame={frame}
            read={readPassage}
            carryOn={carryOn}
            canKeepGoing={canKeepGoing}
            onKeepGoing={keepGoing}
            onHighlight={(picked, color) => void keep(() => highlight(picked, color))}
            onAsk={(picked) => {
              setAskAbout(picked);
              setTab("ask");
            }}
            whoIs={(quote) => namedBy(guide.guide, quote)}
            chapterLabel={chapterLabel}
            onOpenProfile={openProfile}
            onOpen={(passage, at, drawer, who) => setHeld({ passage, at, drawer, who })}
            onFirst={goToFirst}
          />
          {held && heldSource && (
            <HeldMenu
              bookId={book.id}
              key={`${heldSource.chapter}:${heldSource.start}:${heldSource.end}`}
              passage={heldSource}
              at={held.at}
              words={held.words}
              carry={held.picked && !heldNote && carryOnFrom(held.picked)}
              onCopy={
                held.picked &&
                (() =>
                  void navigator.clipboard
                    ?.writeText(heldSource.quote)
                    .catch((e: unknown) => console.error("Could not copy", e)))
              }
              note={heldNote}
              start={held.drawer}
              who={held.who}
              named={namedBy(guide.guide, heldSource.quote)}
              chapterLabel={chapterLabel}
              onWords={() => setNotebook("words")}
              onOpenProfile={openProfile}
              onFirst={goToFirst}
              onCard={(entry, card) => void keep(() => saveCard(book.id, entry, card))}
              guide={guide.guide}
              here={namesHere(heldSource.chapter)}
              onColor={(color) =>
                void keep(() => (heldNote ? recolor(heldNote, heldSource, color) : highlight(heldSource, color)))
              }
              onWrite={(written) => void keep(() => write(heldSource, written))}
              onTag={(id) => void keep(() => tag(heldSource, id))}
              onUntag={(id) => heldNote && void keep(() => untagNote(heldNote, id))}
              tagCount={(id) => notes.filter((n) => n.tags?.includes(id)).length}
              onAsk={() => {
                setUnended(null);
                setAskAbout(heldSource);
                setTab("ask");
              }}
              onExplain={(word) => explain(word, heldSource)}
              onDefined={(definition) => void keep(() => keepWord(definition, heldSource))}
              onAssign={(entry) => void keep(() => assignTo(entry, heldSource))}
              onDelete={() => {
                if (heldNote) void takeOff(heldNote, heldSource);
              }}
              onClose={() => setHeld(null)}
            />
          )}
        </div>
        {hidden && hint === "showing" && (
          <p
            role="status"
            className="pointer-events-none absolute bottom-6 left-1/2 z-10 -translate-x-1/2 rounded-full bg-ink px-4 py-2 text-sm whitespace-nowrap text-page"
          >
            <span className="pointer-coarse:hidden">Click the page or press Esc for the bars</span>
            <span className="hidden pointer-coarse:inline">Tap the middle for the menus</span>
          </p>
        )}
        {sizing && (
          <p
            role="status"
            className="pointer-events-none absolute top-1/2 left-1/2 z-30 -translate-1/2 rounded-full bg-ink px-5 py-2.5 font-semibold whitespace-nowrap text-page"
          >
            Text size {sizing.size}
          </p>
        )}
      </div>
      {story && (
        <StoryScreen
          bookId={book.id}
          chapters={chapters}
          marker={marker}
          place={place}
          state={guide}
          notes={notes}
          names={names}
          hereLabel={hereLabel}
          start={story}
          onShow={(showing, name) => {
            storyAt.current = { showing, name };
          }}
          onClose={() => setStory(null)}
          onOpenFact={openFact}
          onOpenNote={openNote}
          onFirst={goToFirst}
          onGoToChapter={(index) => goToPlace({ chapter: index, offset: 0 })}
          onAsk={(text) => {
            closeStory();
            setQuestion({ text });
            setTab("ask");
          }}
        />
      )}
      <UndoNotice />
      {!covered && !looking && !hidden && (
        <DraftNotice
          bookId={book.id}
          open={held && draftOf.passage(book.id, held.passage)}
          onContinue={(passage) => {
            showPage();
            const target = { chapter: passage.chapter, offset: passage.start };
            if (!view || !inView(view, target)) goToPlace(target);
            setResuming(passage);
          }}
        />
      )}
      {picture && <PictureDialog picture={picture} onClose={() => setPicture(null)} />}
      {met && (
        <NameCard
          key={`${met.passage.chapter}:${met.passage.start}`}
          bookId={book.id}
          entries={met.entries}
          chapterLabel={chapterLabel}
          lastSeen={whereLast}
          onOpen={(entry) => {
            setMet(null);
            openProfile(entry);
          }}
          onFirst={(entry) => {
            setMet(null);
            goToFirst(entry);
          }}
          onEdit={(entry) => {
            setMet(null);
            setHeld({ passage: met.passage, at: null, drawer: "who", who: entry.id });
          }}
          onClose={() => setMet(null)}
        />
      )}
      {footnote && <FootnoteBox {...footnote} onClose={() => setFootnote(null)} />}
      {notebook && (
        <NotebookScreen
          key={notebook}
          start={notebook}
          book={latest ?? book}
          guide={guide.guide}
          place={place}
          hereLabel={hereLabel}
          onAdd={addLoose}
          notes={notes}
          chapterTitle={chapterTitle}
          onOpenNote={openNote}
          onOpenWord={({ chapter, start, end }) => openPlace({ chapter, offset: start, end })}
          onClose={() => setNotebook(null)}
        />
      )}
      {looking && (
        <LookAround
          chapters={chapters}
          lengths={book.chapterLengths}
          place={view?.from ?? place}
          marker={marker}
          highlights={highlights}
          extras={extras}
          notes={notes}
          bookmarks={bookmarks ?? []}
          size={looking}
          style={textStyle}
          chapterTitle={chapterTitle}
          chapterLabel={chapterLabel}
          onGo={(next) => {
            setLooking(null);
            if (!view || !inView(view, next)) goToPlace({ chapter: next.chapter, offset: next.offset });
          }}
          onRemove={(b) =>
            void keep(async () => {
              await db.bookmarks.delete(b.id);
              offerUndo("Removed the bookmark", () => db.bookmarks.put(b));
            })
          }
          onClose={() => setLooking(null)}
        />
      )}
      {(recap === "asked" || recap === "back") && known && (
        <StorySoFar
          guide={guide.guide}
          days={recap === "back" ? away : 0}
          where={`${pages && !scrolling ? `on page ${page + 1} of ` : "in "}${chapterTitle(place.chapter)}`}
          here={view ? namesHere(view.from.chapter) : []}
          note={notes.filter((n) => n.text).sort((a, b) => b.createdAt - a.createdAt)[0]}
          chapterTitle={chapterTitle}
          onMore={() => {
            setRecap("done");
            setStory({ tab: "story" });
          }}
          onOpenEntry={(entry) => {
            setRecap("done");
            openProfile(entry);
          }}
          onClose={() => setRecap("done")}
        />
      )}
      {ending && (
        <TheEnd
          book={latest ?? book}
          notes={notes}
          guesses={guesses}
          chapterTitle={chapterTitle}
          onNotes={() => {
            setEnding(false);
            openPart("notebook");
          }}
          onStory={
            known
              ? () => {
                  setEnding(false);
                  setStory({ tab: "story" });
                }
              : undefined
          }
          onClose={() => setEnding(false)}
        />
      )}
      {going && (
        <GoToPassage
          where={chapterTitle(going.chapter)}
          chapter={chapterLabel(going.chapter)}
          passage={going.end !== undefined && going.end > going.offset}
          onGo={() => goToPlace(going)}
          onStay={() => setGoing(null)}
        />
      )}
    </>
  );
}

/** A part of TaleLeaf that the menu opens. */
type Part = Shown | "search";

/** Sets groups in the menu apart. */
const Gap = () => <span aria-hidden className="mx-1 h-6 w-px shrink-0 bg-line max-lg:hidden" />;

/** Somewhere to go back to: a page, or what the People, Places and Story pages were showing over it. */
interface Stop {
  place: Place;
  name: string;
  /** Which of the chapter's pages, if it has pages. */
  page?: number;
  story?: StoryStart;
}

/** Somewhere in the book to show, and the words there to light up. */
type Target = Place & { end?: number; noteId?: string };

/** Whether something happened to a note beside the text, rather than to the text. */
const isBeside = ({ target }: { target: EventTarget }) => target instanceof Element && !!target.closest("[data-side]");

/** The lines a passage takes up on the page. */
function linesOf(el: HTMLElement, { start, end }: { start: number; end: number }): DOMRect[] {
  return [...el.querySelectorAll("mark, .traced")]
    .filter((mark) => {
      const at = offsetAt(el, mark, 0);
      return at >= start && at < end;
    })
    .flatMap((mark) => [...mark.getClientRects()]);
}

/** Whether the book opens without its bars: on a phone, which has no room to spare. */
const startsBare = () => window.matchMedia("(max-width: 639.98px)").matches;

/** The chapter offset of the character at a point on the screen, if there is one right there. */
function charAt(el: HTMLElement, x: number, y: number, length: number, step: number): number | null {
  const at = charNear(el, x, y, 0, length, step);
  const box = boxAt(el, at);
  return box && x >= box.left - 2 && x <= box.right + 2 && y >= box.top - 6 && y <= box.bottom + 6 ? at : null;
}

const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The chapter's own element, which its offsets are counted in. */
function chapterAround(node: Node): HTMLElement | null {
  const el = node instanceof Element ? node : node.parentElement;
  return el?.closest<HTMLElement>("[data-chapter]") ?? null;
}

function ListenButton({ on, className, onClick }: { on: boolean; className: string; onClick: () => void }) {
  if (!canListen()) return null;
  return (
    <button
      className={`btn-quiet w-11 shrink-0 px-0 ${className}`}
      aria-label="Listen"
      title="Listen from this page"
      aria-expanded={on}
      onClick={onClick}
    >
      <svg width="21" height="21" viewBox="0 0 24 24" fill="none" aria-hidden>
        <path
          d="M4 14v-2a8 8 0 0 1 16 0v2M4 14.5a2 2 0 0 1 4 0v3a2 2 0 0 1-4 0zM16 14.5a2 2 0 0 1 4 0v3a2 2 0 0 1-4 0z"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );
}

/** Turns the page. Just an arrow on phones, where swiping does the same. */
function TurnButton({
  label,
  disabled,
  onClick,
}: {
  label: "Previous" | "Next" | "Finish";
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-ink disabled:opacity-35 sm:btn-plain"
      disabled={disabled}
      onClick={onClick}
    >
      {/* An arrow would look as if there were another page. */}
      <span className={label === "Finish" ? "font-semibold text-leaf" : "max-sm:sr-only"}>{label}</span>
      <svg
        width="10"
        height="16"
        viewBox="0 0 10 16"
        fill="none"
        aria-hidden
        className={label === "Finish" ? "hidden" : "sm:hidden"}
      >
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
