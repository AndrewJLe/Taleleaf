"use client";

import { type RefObject, useEffect, useRef, useState } from "react";
import type { Color } from "@/lib/colors";
import { lookupFor } from "@/lib/dictionary";
import type { GuideEntry } from "@/lib/guide";
import type { PlacedPassage } from "@/lib/selection";
import { MarkAction, MarkMenu, type MenuSpot, spotBeside } from "./MarkMenu";
import { type Drawer, WhoDrawer } from "./PassageDrawers";

interface Props {
  bookId: string;
  frame: RefObject<HTMLElement | null>;
  /** Reads the current selection, or null when no book text is selected. */
  read: () => PlacedPassage | null;
  /** The same words and the rest of their sentence, if that's on the next page. */
  carryOn: (passage: PlacedPassage) => PlacedPassage | null;
  /** Whether the words go on to the end of the page, with another after it. */
  canKeepGoing: (passage: PlacedPassage) => boolean;
  /** Turns the page, to choose where the passage ends. */
  onKeepGoing: (passage: PlacedPassage) => void;
  onHighlight: (passage: PlacedPassage, color: Color) => void;
  onAsk: (passage: PlacedPassage) => void;
  /** Who some words are the name of. */
  whoIs: (quote: string) => GuideEntry[];
  chapterLabel: (chapter: number) => string;
  onOpenProfile: (entry: GuideEntry) => void;
  /** Opens something under the menu, which then no longer needs the words to be selected. */
  onOpen: (passage: PlacedPassage, at: MenuSpot, drawer: Drawer, who?: string) => void;
  /** Goes to where someone is first named. */
  onFirst: (entry: GuideEntry) => void;
}

/**
 * What to do with text the browser has selected. With a mouse it's a small menu by the selection. In a scroll, phones
 * and tablets show their own menu there, which can't be turned off or moved, so ours takes the bottom of the screen.
 * On pages, a finger selects in our own way: see use-touch-select.ts.
 */
export function SelectionMenu({
  bookId,
  frame,
  read,
  carryOn,
  canKeepGoing,
  onKeepGoing,
  onHighlight,
  onAsk,
  whoIs,
  chapterLabel,
  onOpen,
  ...on
}: Props) {
  const [menu, setMenu] = useState<{
    passage: PlacedPassage;
    at: MenuSpot;
    words?: { top: number; bottom: number };
  } | null>(null);
  /** Where the words start and end whose sentence is wanted to its end, on the next page. */
  const [whole, setWhole] = useState<string | null>(null);
  /** While one of the buttons is being pressed, which on iPhones clears the selection first. */
  const choosing = useRef(false);
  // The latest way to read it. The page may still be settling when text is selected.
  const latest = useRef(read);
  useEffect(() => {
    latest.current = read;
  });

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let pressing = false;

    const update = () => {
      if (choosing.current) return;
      const passage = latest.current();
      paint(passage !== null);
      const box = frame.current?.getBoundingClientRect();
      const selection = window.getSelection();
      if (!passage || !box || !selection?.rangeCount) {
        setMenu(null);
        return;
      }
      const lines = [...selection.getRangeAt(0).getClientRects()];
      const at = spotBeside(lines, box);
      if (at === undefined) return setMenu(null);
      const shown = lines.filter((r) => r.width > 0 && r.right > box.left && r.left < box.right);
      const words = {
        top: Math.max(box.top, Math.min(...shown.map((r) => r.top))),
        bottom: Math.min(box.bottom, Math.max(...shown.map((r) => r.bottom))),
      };
      setMenu({ passage, at, ...(at === null && { words }) });
    };

    const later = (wait: number) => {
      clearTimeout(timer);
      timer = setTimeout(update, wait);
    };
    const onChange = () => {
      // The words are marked as the finger moves, before the menu comes.
      if (!choosing.current) paint(latest.current() !== null);
      if (window.getSelection()?.isCollapsed) later(0);
      else if (!pressing) later(250);
    };
    const onDown = () => {
      pressing = true;
    };
    const onUp = () => {
      pressing = false;
      // The click that follows still needs the passage.
      if (choosing.current) setTimeout(() => (choosing.current = false), 300);
      later(0);
    };

    document.addEventListener("selectionchange", onChange);
    document.addEventListener("pointerdown", onDown);
    // Follows the text when it scrolls.
    document.addEventListener("scroll", onChange, { capture: true, passive: true });
    document.addEventListener("pointerup", onUp);
    document.addEventListener("pointercancel", onUp);
    return () => {
      clearTimeout(timer);
      paint(false);
      document.removeEventListener("selectionchange", onChange);
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("scroll", onChange, { capture: true });
      document.removeEventListener("pointerup", onUp);
      document.removeEventListener("pointercancel", onUp);
    };
  }, [frame]);

  if (!menu) return null;

  const spanOf = ({ chapter, start, end }: PlacedPassage) => `${chapter}:${start}:${end}`;
  const longer = carryOn(menu.passage);
  const carried = longer !== null && whole === spanOf(menu.passage);
  const passage = carried ? longer : menu.passage;

  const choose = (action: (passage: PlacedPassage) => void) => () => {
    choosing.current = false;
    window.getSelection()?.removeAllRanges();
    paint(false);
    setMenu(null);
    setWhole(null);
    action(passage);
  };

  const further = canKeepGoing(menu.passage);
  const who = whoIs(menu.passage.quote);
  const open = (drawer: Drawer) => choose((passage) => onOpen(passage, menu.at, drawer));

  return (
    <MarkMenu
      label="Selected text"
      at={menu.at}
      words={menu.words}
      onPress={() => {
        choosing.current = true;
      }}
      about={
        (longer || further) && (
          <CarryOn
            whole={longer && carried}
            onWhole={(on) => {
              setWhole(on ? spanOf(menu.passage) : null);
              // The press that changed this is over, so the menu can follow the selection again.
              choosing.current = false;
            }}
            onKeepGoing={further ? choose(() => onKeepGoing(menu.passage)) : undefined}
          />
        )
      }
      onColor={(color) => choose((passage) => onHighlight(passage, color))()}
      drawer={
        who.length > 0 && (
          <WhoDrawer
            bookId={bookId}
            key={menu.passage.quote}
            entries={who}
            chapterLabel={chapterLabel}
            onOpen={(entry) => choose(() => on.onOpenProfile(entry))()}
            onFirst={(entry) => choose(() => on.onFirst(entry))()}
            onEdit={(entry) => choose((passage) => onOpen(passage, menu.at, "who", entry.id))()}
          />
        )
      }
    >
      <MarkAction onClick={open("tag")}>Tag</MarkAction>
      <MarkAction onClick={open("note")}>Note</MarkAction>
      <MarkAction onClick={open("assign")}>Add to…</MarkAction>
      {who.length === 0 && lookupFor(menu.passage.quote) && <MarkAction onClick={open("define")}>Define</MarkAction>}
      <MarkAction onClick={choose(onAsk)}>Ask</MarkAction>
    </MarkMenu>
  );
}

/** Ways to take in what's on the next page, for words that go on to the end of this one. */
export function CarryOn({
  whole,
  onWhole,
  onKeepGoing,
}: {
  /** Whether the rest of the sentence is included, or null if it ends on this page. */
  whole: boolean | null;
  onWhole: (on: boolean) => void;
  onKeepGoing?: () => void;
}) {
  return (
    <div className="w-0 min-w-full border-b border-line">
      {whole !== null && (
        <label className="flex min-h-11 cursor-pointer items-center gap-2.5 px-4.5 py-2">
          <input
            type="checkbox"
            className="size-5 shrink-0 accent-leaf"
            checked={whole}
            onChange={(e) => onWhole(e.target.checked)}
          />
          Include the rest of the sentence
        </label>
      )}
      {onKeepGoing && (
        <button
          className={`flex min-h-11 w-full items-center justify-between gap-2.5 px-4.5 py-2 text-left hover:bg-tint ${whole !== null ? "border-t border-line" : ""}`}
          onClick={onKeepGoing}
        >
          <span>
            <span className="block font-semibold text-leaf">Extend highlight onto the next page</span>
            <span className="block text-sm text-muted">
              Turns the page, then you <span className="pointer-coarse:hidden">click</span>
              <span className="pointer-fine:hidden">tap</span> the last word
            </span>
          </span>
          <svg width="9" height="15" viewBox="0 0 10 16" fill="none" aria-hidden className="shrink-0 text-leaf">
            <path
              d="M1.5 1.5L8 8l-6.5 6.5"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      )}
    </div>
  );
}

/**
 * Marks the selected words, or stops. On an iPhone the system draws the selection as a layer of its own, which can end
 * up behind the page, and ::selection does nothing there. This is painted with the text itself, so it always shows.
 */
function paint(on: boolean) {
  if (!("highlights" in CSS) || !window.matchMedia("(pointer: coarse)").matches) return;
  const selection = window.getSelection();
  if (on && selection?.rangeCount) CSS.highlights.set("picked", new Highlight(selection.getRangeAt(0).cloneRange()));
  else CSS.highlights.delete("picked");
}
