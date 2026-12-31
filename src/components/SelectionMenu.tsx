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
 * What to do with selected text. With a mouse it's a small menu by the selection. Phones and tablets show
 * their own menu there, which can't be turned off or moved, so on those ours takes the bottom of the screen.
 */
export function SelectionMenu({
  bookId,
  frame,
  read,
  carryOn,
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
        longer && (
          <label className="flex min-h-11 w-0 min-w-full cursor-pointer items-center gap-2.5 border-b border-line px-4.5 py-2">
            <input
              type="checkbox"
              className="size-5 shrink-0 accent-leaf"
              checked={carried}
              onChange={(e) => {
                setWhole(e.target.checked ? spanOf(menu.passage) : null);
                // The press that changed this is over, so the menu can follow the selection again.
                choosing.current = false;
              }}
            />
            Include the rest of the sentence
          </label>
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
