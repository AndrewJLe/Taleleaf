"use client";

import { useLiveQuery } from "dexie-react-hooks";
import Link from "next/link";
import {
  type CSSProperties,
  type MouseEvent,
  type PointerEvent,
  type TouchEvent,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { Color } from "@/lib/colors";
import { addNote, db, saveReading } from "@/lib/db";
import { chapterNames } from "@/lib/chapter-names";
import { type GuideEntry, proofOf } from "@/lib/guide";
import { inView, later, reached, samePlace, type View } from "@/lib/marker";
import { namedBy, namesOn } from "@/lib/named";
import { boxAt, Pages, startPageAt } from "@/lib/pages";
import { offsetAt, type Passage, type PlacedPassage, selectedPassage } from "@/lib/selection";
import { SAMPLE } from "@/lib/sample";
import { FONTS } from "@/lib/settings";
import {
  chapterLength,
  chapterText,
  highlightsOf,
  inBookOrder,
  noteAt,
  progress,
  sameWords,
  sentenceAround,
} from "@/lib/text";
import { shortName } from "@/lib/story";
import { assign, type Change, recolor, removeHighlight, tuck } from "@/lib/tidy";
import type { Book, Chapter, Note, Place, Source, Stamped } from "@/lib/types";
import { useBackStep } from "@/lib/use-back-step";
import { useGuide } from "@/lib/use-guide";
import { updateSettings, useSettings } from "@/lib/use-settings";
import { AskPanel } from "./AskPanel";
import { ChapterMenu } from "./ChapterMenu";
import { ChapterText, type Highlight } from "./ChapterText";
import { GoToPassage } from "./GoToPassage";
import { GuidePanel } from "./GuidePanel";
import { HeldMenu } from "./HeldMenu";
import { Leaves } from "./Leaves";
import { type MenuSpot, spotBeside } from "./MarkMenu";
import { MarkerPanel } from "./MarkerPanel";
import { PhoneTabs } from "./PhoneTabs";
import { NotesPanel } from "./NotesPanel";
import type { Drawer } from "./PassageDrawers";
import { ScrollText } from "./ScrollText";
import { SelectionMenu } from "./SelectionMenu";
import { ReadingSettings } from "./settings/ReadingSettings";
import { SettingsMenu } from "./SettingsMenu";
import { type Beside, SideNotes } from "./SideNotes";
import { SidePanel, type Tab } from "./SidePanel";
import { BackArrow } from "./story/parts";
import { StoryScreen, type StoryStart } from "./story/StoryScreen";
import { UndoBar } from "./UndoBar";

const GAP = 64;
/** How much of the screen, at each side, turns the page when touched. */
const EDGE = 0.28;
/** How long a page takes to turn, in milliseconds. */
const TURN = 320;
/** How long words stay lit after going to them. The same as in globals.css. */
const FLASH = 2600;
const EASE = "cubic-bezier(0.25, 0.7, 0.25, 1)";
/** How the bars come and go in focus mode. */
const BAR = "transition-[translate,opacity,visibility] duration-200 motion-reduce:transition-none";
const NO_HIGHLIGHTS: Highlight[] = [];

export function Reader({ book, chapters }: { book: Book; chapters: Chapter[] }) {
  const [place, setPlace] = useState<Place>(() => ({
    chapter: Math.min(book.place.chapter, chapters.length - 1),
    offset: book.place.offset,
  }));
  const [size, setSize] = useState({ width: 0, height: 0 });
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
  /** The end of the last page really read. */
  const [marker, setMarker] = useState<Place>(book.marker);
  /** Where you were before jumping elsewhere. Your saved place stays there until you return. */
  const [returnTo, setReturnTo] = useState<Place | null>(null);
  /** Whether that's because you read on somewhere else. */
  const [elsewhere, setElsewhere] = useState(false);
  /** Where you were before each time you went somewhere, oldest first, for going back a step at a time. */
  const [trail, setTrail] = useState<Stop[]>([]);
  /** Where the last of those steps led. Reading on from there leaves them behind. */
  const landed = useRef<Place | null>(null);
  // Where there's room, the sample opens with its guide, to show what makes this more than a reader.
  const [tab, setTab] = useState<Tab | null>(() =>
    book.id === SAMPLE.id && book.lastReadAt === null && window.matchMedia("(min-width: 1024px)").matches
      ? "guide"
      : null,
  );
  /** What the People, Places and Story pages opened with, while they cover the book. */
  const [story, setStory] = useState<StoryStart | null>(null);
  /** What those pages are showing now, and its name. */
  const storyAt = useRef<{ showing: StoryStart; name: string } | null>(null);
  /** A question to start from in Ask. */
  const [question, setQuestion] = useState<{ text: string } | null>(null);
  /** Selected text to ask about. */
  const [askAbout, setAskAbout] = useState<Passage | null>(null);
  /** A passage the reader has asked to see, waiting for a yes. */
  const [going, setGoing] = useState<Target | null>(null);
  /** A note to point out in the panel for a moment. */
  const [activeId, setActiveId] = useState<string | null>(null);
  /** Words that light up for a moment, after going to them. */
  const [flash, setFlash] = useState<{ chapter: number; start: number; end: number } | null>(null);
  /** The highlight whose menu is open, or the words that something was opened for. */
  const [held, setHeld] = useState<{ noteId?: string; passage: Source; at: MenuSpot; drawer?: Drawer } | null>(null);
  /** The last change made to a passage that can be undone, numbered so that each one starts afresh. */
  const [done, setDone] = useState<{ change: Change; id: number; about?: GuideEntry } | null>(null);
  const say = (change: Change, about?: GuideEntry) => setDone((old) => ({ change, id: (old?.id ?? 0) + 1, about }));
  const frame = useRef<HTMLDivElement>(null);
  const flow = useRef<HTMLDivElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  /** What's pressing the page, unless that press only closes something. */
  const press = useRef<string | null>(null);
  /** Whether the bars are showing, in focus mode. */
  const [bars, setBars] = useState(true);
  /** Says how to get the bars back, the first time they go. */
  const [hint, setHint] = useState<"new" | "showing" | "seen">("new");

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
  const scrolling = settings.layout === "scroll";
  // With a panel open there's nothing to focus on, and phones need the tabs to leave it.
  const focus = settings.focus && !tab;
  const hidden = focus && !bars;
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
  const guide = useGuide(book, chapters, marker);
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
      }) as CSSProperties,
    [align, font, letterSpacing, lineSpacing, paragraphSpacing, textSize, width, wordSpacing],
  );

  useLayoutEffect(() => {
    const el = frame.current;
    if (!el || scrolling) return;
    const measure = () => setSize({ width: el.clientWidth, height: el.clientHeight });
    measure();
    const watcher = new ResizeObserver(measure);
    watcher.observe(el);
    return () => {
      watcher.disconnect();
      // These pages are about to go. Measured again later, they'd say the whole chapter is on one page.
      setLaidOut(null);
      setSize({ width: 0, height: 0 });
      laidOutChapter.current = null;
      // The scroll starts with the page's first line.
      const { place, view } = onScreen.current;
      if (view && !samePlace(view.from, place)) setPlace(view.from);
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
      const shifted = startPageAt(el, size.width + GAP, same && !last ? place.offset : undefined);
      laidOutChapter.current = place.chapter;
      setLaidOut(new Pages(el, size.width + GAP, chapter, shifted));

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
  const kept = useRef({ place: book.place, marker: book.marker });
  const save = useCallback(
    (change: { place?: Place; marker?: Place }) => {
      const next = { ...kept.current, ...change };
      if (samePlace(next.place, kept.current.place) && samePlace(next.marker, kept.current.marker)) return;
      kept.current = next;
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
    kept.current = { place: latest.place, marker: latest.marker };
    setMarker(latest.marker);
    // Nothing to say if it's the same page.
    const { place, view } = onScreen.current;
    const here = samePlace(place, latest.place) || (view !== null && inView(view, latest.place));
    setReturnTo(here ? null : latest.place);
    setElsewhere(!here);
  }, [latest]);

  /** Moves to a page as part of reading, rather than as a jump. */
  const go = useCallback(
    (next: Place) => {
      setPlace(next);
      // Reading on here, rather than going to where another device got to, makes this your place again.
      if (elsewhere) setReturnTo(null);
      if (returnTo && !elsewhere) return;
      setTrail([]);
      save({ place: next });
    },
    [elsewhere, returnTo, save],
  );

  /** Where you are, for coming back to. */
  function here(): Stop {
    if (story && storyAt.current) return { place, story: storyAt.current.showing, name: storyAt.current.name };
    const chapter = chapterLabel(place.chapter);
    return { place, name: chapter, page: pages ? pages.pageOf(place.offset) + 1 : undefined };
  }

  /** Moves elsewhere in the book, remembering where you were. */
  function jump(next: Place) {
    setTurning(null);
    if (!returnTo) setElsewhere(false);
    setReturnTo(returnTo ?? place);
    setTrail([...trail, here()]);
    landed.current = next;
    setPlace(next);
  }

  /** Moves somewhere that becomes your place, which can still be taken back. */
  function moveTo(move: () => void, next: Place) {
    const from = here();
    move();
    setTrail([from]);
    landed.current = next;
  }

  /** Goes back to where you were before the last time you went somewhere. */
  function goBack() {
    const stop = trail.at(-1);
    if (!stop) return;
    setTurning(null);
    setFlash(null);
    setTrail(trail.slice(0, -1));
    landed.current = stop.place;
    setPlace(stop.place);
    if (stop.story) setStory(stop.story);
    if (returnTo && !elsewhere && samePlace(stop.place, returnTo)) setReturnTo(null);
    else if (!returnTo) save({ place: stop.place });
  }
  useBackStep(trail.length > 0, story !== null, goBack);

  /** Makes this page the one you're reading, wherever you came from. */
  function readFrom(next: Place, newMarker?: Place) {
    setReturnTo(null);
    setTrail([]);
    setPlace(next);
    if (newMarker) setMarker(newMarker);
    save({ place: next, ...(newMarker && { marker: newMarker }) });
  }

  const back = trail.at(-1);
  const page = pages?.pageOf(place.offset) ?? 0;
  // The chapter's first page is shown as it should be, without the space that lined up a later one.
  useLayoutEffect(() => {
    if (!pages?.shifted || page > 0 || !flow.current) return;
    startPageAt(flow.current, size.width + GAP);
    setLaidOut(new Pages(flow.current, size.width + GAP, chapter));
  }, [chapter, page, pages, size.width]);
  const ahead = !reached(marker, place, book.chapterLengths);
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
  // A page holds a little less than the scroll did. Say where the rest went.
  const cutOff = !scrolling && lastSeen !== null && view !== null && later(lastSeen, view.to) !== view.to;
  useEffect(() => {
    if (scrolling || !lastSeen) return;
    const timer = setTimeout(() => setLastSeen(null), 4000);
    return () => clearTimeout(timer);
  }, [lastSeen, scrolling]);
  /** The last thing read, for going back to it. */
  const markerSpot = { chapter: marker.chapter, offset: Math.max(0, marker.offset - 1) };
  const markerHere = view !== null && inView(view, markerSpot);
  const atStart = place.chapter === 0 && page === 0;
  const atEnd = place.chapter === chapters.length - 1 && pages !== null && page >= pages.count - 1;

  const turn = useCallback(
    (by: 1 | -1) => {
      hideBars();
      setLastSeen(null);
      if (scrolling) {
        const el = frame.current;
        el?.scrollBy({ top: by * 0.88 * el.clientHeight, behavior: calm() ? "auto" : "smooth" });
        return;
      }
      if (!pages) return;
      if (settings.turnMotion && !calm()) setTurning({ by, chapter: place.chapter });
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
    [book.chapterLengths, chapters.length, go, hideBars, pages, place, scrolling, settings.turnMotion],
  );

  // Reading on from the marker brings it to the end of the page. Pages can shift
  // while the book's font is still loading, so wait for that first.
  useEffect(() => {
    if (scrolling || !view || ahead || document.fonts.status !== "loaded") return;
    if (later(marker, view.to) === marker) return;
    setMarker(view.to);
    save({ marker: view.to });
  }, [ahead, marker, save, scrolling, view]);

  /** The same, for one long scroll: reading on moves the marker, and skipping past text doesn't. */
  function onView(now: View, { near, still, moved }: { near: boolean; still: boolean; moved: boolean }) {
    setScrolled(now);
    const reading = reached(marker, now.from, book.chapterLengths) || (near && !ahead);
    const next = reading ? later(marker, now.to) : marker;
    if (next !== marker) setMarker(next);
    if (!moved) {
      // Only the text changed shape, or the reader switched to scrolling. The place stays exactly as it was.
      if (still) save({ marker: next });
      return;
    }
    const returned = returnTo && reading && (inView(now, returnTo) || (elsewhere && still));
    if (returned) {
      setReturnTo(null);
      setTrail([]);
    }
    if (!reading && !returnTo) {
      setElsewhere(false);
      setReturnTo(place);
      setTrail([here()]);
    } else if (!returnTo && trail.length > 0 && !(landed.current && inView(now, landed.current))) {
      setTrail([]);
    }
    setPlace(now.from);
    const placed = returned || (!returnTo && reading);
    if (still) save({ ...(placed && { place: now.from }), marker: next });
  }

  // Turning pages back to where you were ends the detour.
  useEffect(() => {
    if (scrolling || !view || ahead || !returnTo || !inView(view, returnTo)) return;
    setReturnTo(null);
    setTrail([]);
    setPlace(returnTo);
  }, [ahead, returnTo, scrolling, view]);

  /** The selected text, kept to this page if there are pages. */
  const readPassage = useCallback(() => {
    const selection = window.getSelection();
    if (!selection?.rangeCount) return null;
    const start = selection.getRangeAt(0).startContainer;
    const el = chapterAround(start) ?? flow.current;
    if (!el || !frame.current?.contains(el)) return null;
    const index = Number(el.dataset.chapter);
    const text = chapters[index]!;
    const [from, to] = view && !scrolling ? [view.from.offset, view.to.offset] : [0, chapterLength(text)];
    const passage = selectedPassage(selection, el, text, from, to);
    return passage && { ...passage, chapter: index };
  }, [chapters, scrolling, view]);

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
  /** Words that something was opened for stand out too, as they're no longer selected. */
  const pointed = held && !held.noteId ? held.passage : traced;
  /** Set for a moment after one is chosen, so that it stays while the panel closes on a phone. */
  const pinned = useRef<ReturnType<typeof setTimeout>>(undefined);
  // Reading on is enough to be done with it, even if nothing says the pointer has left.
  useEffect(() => {
    setTraced(null);
    setHeld(null);
  }, [place]);

  const dropDone = useCallback(() => setDone(null), []);

  /** On small screens the panel covers the page, so close it to show the page again. */
  const showPage = () => {
    if (!window.matchMedia("(min-width: 1024px)").matches) setTab(null);
  };

  async function highlight(picked: PlacedPassage, color: Color) {
    const same = notes.find((note) => highlightsOf(note).some((h) => sameWords(h, picked)));
    if (same) await recolor(same, picked, color);
    else await addNote({ bookId: book.id, ...picked, color, text: "" });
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
  const heldNote = held?.noteId ? notes.find((n) => n.id === held.noteId) : undefined;
  const heldSource = held?.noteId
    ? heldNote && highlightsOf(heldNote).find((h) => sameWords(h, held.passage))
    : held?.passage;

  /** Who and what the page names. */
  const namesHere = (chapter: number) => {
    const text = chapterText(chapters[chapter]!);
    const from = view?.from.chapter === chapter ? view.from.offset : 0;
    const to = view?.to.chapter === chapter ? view.to.offset : text.length;
    return namesOn(guide.guide, text.slice(from, to));
  };

  async function assignTo(entry: GuideEntry, picked: Source) {
    const note = heldNote ?? notes.find((n) => highlightsOf(n).some((h) => sameWords(h, picked)));
    say(await assign(book.id, picked, { kind: entry.kind, name: entry.name }, note), entry);
  }

  /** Asks what a word means where it is, along with the sentence it's in. */
  function explain(word: string, { chapter, start, end }: Source) {
    const text = chapterText(chapters[chapter]!);
    const limit = view?.to.chapter === chapter ? view.to.offset : text.length;
    const span = sentenceAround(text, start, end, limit);
    setAskAbout({ ...span, quote: text.slice(span.start, span.end) });
    setQuestion({ text: `What does “${word}” mean here?` });
    setTab("ask");
  }

  const openProfile = (entry: GuideEntry) =>
    setStory({ tab: entry.kind === "character" ? "people" : "places", id: entry.id });

  async function addFromPanel(text: string) {
    const here = { chapter: place.chapter, start: place.offset, end: place.offset, quote: "" };
    await addNote({ bookId: book.id, ...here, text });
  }

  /** Keeps what was written about a passage, highlighting it if it wasn't already. */
  async function write(picked: Source, text: string) {
    const note = heldNote ?? notes.find((n) => !n.text && highlightsOf(n).some((h) => sameWords(h, picked)));
    if (note) await db.notes.update(note.id, { text, tucked: undefined });
    else await addNote({ bookId: book.id, ...picked, text });
  }

  /** Notes to show beside the text, each next to the first of its highlights that's there. */
  const beside = useMemo<Beside[]>(() => {
    if (!scrolling && !view) return [];
    const here = (s: Source) => scrolling || inView(view!, { chapter: s.chapter, offset: s.start });
    return notes
      .filter((note) => note.text)
      .flatMap((note) => {
        const first = new Map<number, Source>();
        for (const source of highlightsOf(note).filter(here)) {
          const other = first.get(source.chapter);
          if (!other || source.start < other.start) first.set(source.chapter, source);
        }
        return [...first.values()].map((source) => ({ note, source }));
      })
      .sort((a, b) => a.source.chapter - b.source.chapter || a.source.start - b.source.start);
  }, [notes, scrolling, view]);

  const sideNotes = (
    <SideNotes
      items={beside}
      column={width}
      paged={!scrolling}
      layout={scrolling ? textStyle : pages}
      onTuck={(note, tucked) => void keep(() => tuck([note], tucked))}
      onTuckAll={(tucked) => void keep(() => tuck(notes, tucked))}
      onEdit={({ note, source }) => {
        const el = frame.current?.querySelector<HTMLElement>(`[data-chapter="${source.chapter}"]`);
        const box = frame.current?.getBoundingClientRect();
        const at = el && box && spotBeside(linesOf(el, source), box);
        if (at !== undefined) setHeld({ noteId: note.id, passage: source, at, drawer: "note" });
      }}
      onDelete={({ note, source }) => void keep(async () => say(await removeHighlight(note, source)))}
    />
  );

  /** Shows a note's page, or the page of one of its other highlights. */
  function openNote(note: Note, at: Pick<Source, "chapter" | "start" | "end"> = note) {
    openPlace({ chapter: at.chapter, offset: at.start, end: at.end, noteId: note.id });
  }

  /** Lights up the words that were asked for, and their note in the panel. */
  function pointOut({ chapter, offset, end = offset, noteId }: Target) {
    if (end > offset) setFlash({ chapter, start: offset, end });
    if (noteId) setActiveId(noteId);
  }

  /** Shows a passage, asking first if it's on another page. */
  function openPlace(target: Target) {
    if (!view || !inView(view, target)) return setGoing(target);
    pointOut(target);
    if (story) closeStory();
    showPage();
  }

  /** Leaves the People, Places and Story pages for this page, with a way back to them. */
  function closeStory() {
    setTrail([...trail, here()]);
    landed.current = place;
    setStory(null);
  }

  function goToPlace(target: Target) {
    jump({ chapter: target.chapter, offset: target.offset });
    setGoing(null);
    setStory(null);
    pointOut(target);
    showPage();
  }

  function onPointerDown(event: PointerEvent) {
    if (isBeside(event)) return;
    const closing = held || !window.getSelection()?.isCollapsed || document.querySelector(":popover-open");
    press.current = closing ? null : event.pointerType;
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
    if (!event.target.closest("mark")) return onTap(event);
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
    if (story) return;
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
        updateSettings({ focus: !settings.focus });
      } else if (event.key === "Escape") {
        setBars(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [hideBars, scrolling, settings.focus, story, turn]);

  function onTouchEnd(event: TouchEvent) {
    const from = touch.current;
    const to = event.changedTouches[0];
    touch.current = null;
    if (scrolling || !from || !to || !window.getSelection()?.isCollapsed) return;
    const x = to.clientX - from.x;
    if (Math.abs(x) <= 50 || Math.abs(x) <= 2 * Math.abs(to.clientY - from.y)) return;
    press.current = null;
    turn(x < 0 ? 1 : -1);
  }

  return (
    <>
      <div
        inert={story !== null}
        // Exactly one screen. A scrollbar on the window would change the width that everything here is fitted to.
        className={`relative flex h-dvh flex-col overflow-clip bg-page ${story ? "invisible" : ""}`}
      >
        <header
          className={`flex items-center justify-between gap-3 border-b border-line bg-panel px-4 py-2 sm:gap-4 sm:px-6 ${
            focus ? `absolute inset-x-0 top-0 z-20 ${BAR} ${hidden ? "invisible -translate-y-3 opacity-0" : ""}` : ""
          }`}
        >
          <div className="flex shrink-0 items-center gap-4 sm:min-w-0 sm:shrink">
            <Link
              href="/library"
              className="flex min-h-11 shrink-0 items-center font-semibold text-leaf hover:underline"
            >
              Library
            </Link>
            <h1 className="hidden truncate font-semibold sm:block">{book.title}</h1>
          </div>
          <div className="flex min-w-0 items-center gap-1">
            <ChapterMenu
              titles={names}
              current={place.chapter}
              position={
                scrolling
                  ? `${percent(place.offset / Math.max(1, book.chapterLengths[place.chapter]!))}% through`
                  : pages
                    ? `Page ${page + 1} of ${pages.count}`
                    : ""
              }
              marked={marker.chapter}
              onPick={(index) => {
                const next = { chapter: index, offset: 0 };
                // Starting the next chapter when you've finished this one is just reading on.
                if (index > marker.chapter && reached(marker, next, book.chapterLengths)) moveTo(() => go(next), next);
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
            <ReadingSettings />
            <SettingsMenu reading />
          </div>
        </header>

        <div className="flex min-h-0 flex-1">
          <div
            className="reading-area relative isolate flex min-w-0 flex-1 flex-col"
            onWheel={scrolling ? hideBars : undefined}
            onTouchMove={scrolling ? hideBars : undefined}
          >
            <Leaves column={width + 50} quiet />
            {(returnTo || back) && (
              <div
                data-strip
                // Over the space above the text, so that the text itself never moves. A phone has no such space.
                // Slides out from under the top bar while that covers the page.
                className={`z-10 flex min-h-12 items-center gap-x-4 bg-note sm:min-h-11 px-3 text-ink sm:absolute sm:inset-x-0 sm:top-0 sm:px-6 ${
                  focus ? `${BAR} ${hidden ? "" : "translate-y-[61px]"}` : ""
                }`}
              >
                {back ? (
                  <button
                    className="inline-flex h-9.5 min-w-0 sm:h-8.5 items-center gap-2.5 rounded-full bg-leaf pr-4 pl-3.5 font-semibold text-on-leaf hover:bg-leaf-strong"
                    onClick={goBack}
                  >
                    <BackArrow />
                    <span className="truncate">
                      Back to {/* In a scroll there are no page numbers to tell two places in a chapter apart. */}
                      {scrolling && !back.story && back.place.chapter === place.chapter ? "where you were" : back.name}
                      {back.page && <span className="max-sm:hidden">, page {back.page}</span>}
                    </span>
                  </button>
                ) : (
                  <button
                    className="h-9.5 shrink-0 sm:h-8.5 rounded-full bg-leaf px-4 font-semibold text-on-leaf hover:bg-leaf-strong"
                    onClick={() => {
                      setPlace(returnTo!);
                      setReturnTo(null);
                    }}
                  >
                    {elsewhere ? "Go to that page" : "Return to your place"}
                  </button>
                )}
                {returnTo && (elsewhere || ahead) && (
                  <span className="min-w-0 truncate max-md:hidden">
                    {elsewhere
                      ? "You’ve been reading this on another device."
                      : "You’ve skipped ahead, so this doesn’t count as read."}
                  </span>
                )}
                {returnTo ? (
                  <button
                    className="ml-auto min-h-11 shrink-0 rounded-lg px-2 font-semibold hover:underline"
                    onClick={() => readFrom(place, ahead && view ? view.to : undefined)}
                  >
                    {ahead ? "I’ve read up to here" : "Read from here"}
                  </button>
                ) : (
                  <button
                    aria-label="Stay here"
                    title="Stay here"
                    className="ml-auto grid size-10 shrink-0 place-items-center rounded-lg hover:bg-page/50"
                    onClick={() => setTrail([])}
                  >
                    <svg width="13" height="13" viewBox="0 0 14 14" aria-hidden>
                      <path d="M2 2l10 10M12 2L2 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                    </svg>
                  </button>
                )}
              </div>
            )}
            {scrolling ? (
              <ScrollText
                frame={frame}
                chapters={chapters}
                place={place}
                highlights={highlights}
                flash={flash}
                traced={pointed}
                style={textStyle}
                onPointerDown={onPointerDown}
                onClick={onTextClick}
                onLeave={(top) => {
                  leftAt.current = top;
                }}
                onView={onView}
              >
                {sideNotes}
              </ScrollText>
            ) : (
              <main
                className={`relative flex min-h-0 flex-1 touch-manipulation overflow-clip justify-center px-6 pt-8 sm:pt-12 ${focus ? "pb-6 sm:pb-10" : "pb-2"}`}
                onPointerDown={onPointerDown}
                onClick={onTextClick}
              >
                {sideNotes}
                <div
                  ref={frame}
                  className="h-full w-full overflow-clip"
                  style={{ maxWidth: width }}
                  onTouchStart={(e) => {
                    const t = e.touches.length === 1 ? e.touches[0] : undefined;
                    touch.current = t ? { x: t.clientX, y: t.clientY } : null;
                  }}
                  onTouchEnd={onTouchEnd}
                >
                  <div
                    ref={flow}
                    data-chapter={place.chapter}
                    className="wrap-break-word"
                    style={{
                      ...textStyle,
                      height: size.height || undefined,
                      columnWidth: size.width || undefined,
                      columnGap: GAP,
                      columnFill: "auto",
                      transform: `translateX(${-page * (size.width + GAP)}px)`,
                      transition: turning?.chapter === place.chapter ? `transform ${TURN}ms ${EASE}` : undefined,
                      visibility: pages ? "visible" : "hidden",
                    }}
                  >
                    <ChapterText
                      chapter={chapter}
                      notes={highlights.get(place.chapter) ?? NO_HIGHLIGHTS}
                      flash={flash?.chapter === place.chapter ? flash : null}
                      traced={pointed?.chapter === place.chapter ? pointed : null}
                    />
                  </div>
                </div>
              </main>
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
              className={`mx-auto flex w-full items-center gap-3 px-3 py-1 sm:px-6 sm:py-3 ${scrolling ? "justify-center" : "justify-between"} ${
                focus
                  ? `absolute inset-x-0 bottom-0 z-10 border-t border-line bg-panel max-sm:bottom-14 sm:px-[max(1.5rem,calc(50%-20rem))] ${BAR} ${hidden ? "invisible translate-y-3 opacity-0" : ""}`
                  : "max-w-[688px]"
              }`}
            >
              {!scrolling && <TurnButton label="Previous" disabled={atStart} onClick={() => turn(-1)} />}
              <MarkerPanel
                chapterTitle={chapterTitle(marker.chapter)}
                percent={percent(progress(book.chapterLengths, marker))}
                onThisPage={markerHere}
                onGo={() => moveTo(() => readFrom(markerSpot), markerSpot)}
                onMoveHere={() => {
                  if (view) readFrom(place, view.to);
                }}
              >
                {scrolling && scrolled && (
                  <>
                    {percent(scrolled.to.offset / Math.max(1, book.chapterLengths[scrolled.to.chapter]!))}% of chapter
                    <span className="mx-1.5" aria-hidden>
                      ·
                    </span>
                    {percent(progress(book.chapterLengths, scrolled.to))}% of book
                  </>
                )}
                {pages && !scrolling && (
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
              {!scrolling && <TurnButton label="Next" disabled={atEnd} onClick={() => turn(1)} />}
            </nav>
          </div>
          <SidePanel
            tab={tab}
            onTab={setTab}
            onClose={() => setTab(null)}
            guide={
              <GuidePanel
                state={guide}
                page={
                  view && {
                    chapter: view.from.chapter,
                    start: view.from.offset,
                    end:
                      view.to.chapter === view.from.chapter ? view.to.offset : book.chapterLengths[view.from.chapter]!,
                  }
                }
                notes={notes}
                chapterTitle={chapterTitle}
                onOpenPlace={openPlace}
                onOpenNote={openNote}
                onTrace={(fact) => {
                  if (!pinned.current) trace(fact);
                }}
                onOpenStory={(tab, id) => setStory({ tab, id })}
                onShowTrace={(fact) => {
                  trace(fact);
                  clearTimeout(pinned.current);
                  pinned.current = setTimeout(() => {
                    pinned.current = undefined;
                    setTraced(null);
                  }, 3000);
                  showPage();
                }}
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
                start={question}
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
                onAdd={addFromPanel}
                onOpenNote={openNote}
                activeId={activeId}
              />
            }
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
            tab={tab}
            onTab={setTab}
            className={focus ? `${BAR} ${hidden ? "invisible translate-y-3 opacity-0" : ""}` : ""}
          />
          <SelectionMenu
            frame={frame}
            read={readPassage}
            onHighlight={(picked, color) => void keep(() => highlight(picked, color))}
            onAsk={(picked) => {
              setAskAbout(picked);
              setTab("ask");
            }}
            whoIs={(quote) => namedBy(guide.guide, quote)}
            chapterLabel={chapterLabel}
            onOpenProfile={openProfile}
            onOpen={(passage, at, drawer) => setHeld({ passage, at, drawer })}
          />
          {held && heldSource && (
            <HeldMenu
              key={`${heldSource.chapter}:${heldSource.start}:${heldSource.end}`}
              passage={heldSource}
              at={held.at}
              note={heldNote}
              start={held.drawer}
              guide={guide.guide}
              here={namesHere(heldSource.chapter)}
              onColor={(color) =>
                void keep(() => (heldNote ? recolor(heldNote, heldSource, color) : highlight(heldSource, color)))
              }
              onWrite={(text) => void keep(() => write(heldSource, text))}
              onAsk={() => {
                setAskAbout(heldSource);
                setTab("ask");
              }}
              onExplain={(word) => explain(word, heldSource)}
              onAssign={(entry) => void keep(() => assignTo(entry, heldSource))}
              onDelete={() => {
                if (heldNote) void keep(async () => say(await removeHighlight(heldNote, heldSource)));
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
            <span className="hidden pointer-coarse:inline">Tap the page for the bars</span>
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
          start={story}
          onShow={(showing, name) => {
            storyAt.current = { showing, name };
          }}
          onClose={() => setStory(null)}
          onOpenPlace={openPlace}
          onOpenNote={openNote}
          onGoToChapter={(index) => goToPlace({ chapter: index, offset: 0 })}
          onAsk={(text) => {
            closeStory();
            setQuestion({ text });
            setTab("ask");
          }}
        />
      )}
      {going && (
        <GoToPassage where={chapterTitle(going.chapter)} onGo={() => goToPlace(going)} onStay={() => setGoing(null)} />
      )}
    </>
  );
}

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
  return [...el.querySelectorAll("mark")]
    .filter((mark) => {
      const at = offsetAt(el, mark, 0);
      return at >= start && at < end;
    })
    .flatMap((mark) => [...mark.getClientRects()]);
}

const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The chapter's own element, which its offsets are counted in. */
function chapterAround(node: Node): HTMLElement | null {
  const el = node instanceof Element ? node : node.parentElement;
  return el?.closest<HTMLElement>("[data-chapter]") ?? null;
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
