"use client";

import { type RefObject, useEffect, useRef, useState } from "react";
import type { Color } from "@/lib/colors";
import { lookupFor } from "@/lib/dictionary";
import type { GuideEntry } from "@/lib/guide";
import type { PlacedPassage } from "@/lib/selection";
import { MarkAction, MarkMenu, type MenuSpot, spotBeside } from "./MarkMenu";
import { type Drawer, WhoDrawer } from "./PassageDrawers";

interface Props {
  frame: RefObject<HTMLElement | null>;
  /** Reads the current selection, or null when no book text is selected. */
  read: () => PlacedPassage | null;
  onHighlight: (passage: PlacedPassage, color: Color) => void;
  onNote: (passage: PlacedPassage) => void;
  onAsk: (passage: PlacedPassage) => void;
  /** Who some words are the name of. */
  whoIs: (quote: string) => GuideEntry[];
  chapterLabel: (chapter: number) => string;
  onOpenProfile: (entry: GuideEntry) => void;
  /** Opens something under the menu, which then no longer needs the words to be selected. */
  onOpen: (passage: PlacedPassage, at: MenuSpot, drawer: Drawer) => void;
}

/**
 * What to do with selected text. With a mouse it's a small menu by the selection. Phones and tablets show
 * their own menu there, which can't be turned off or moved, so on those ours takes the bottom of the screen.
 */
export function SelectionMenu({
  frame,
  read,
  onHighlight,
  onNote,
  onAsk,
  whoIs,
  chapterLabel,
  onOpenProfile,
  onOpen,
}: Props) {
  const [menu, setMenu] = useState<{ passage: PlacedPassage; at: MenuSpot } | null>(null);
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
      const box = frame.current?.getBoundingClientRect();
      const selection = window.getSelection();
      if (!passage || !box || !selection?.rangeCount) {
        setMenu(null);
        return;
      }
      const at = spotBeside([...selection.getRangeAt(0).getClientRects()], box);
      setMenu(at === undefined ? null : { passage, at });
    };

    const later = (wait: number) => {
      clearTimeout(timer);
      timer = setTimeout(update, wait);
    };
    const onChange = () => {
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
      document.removeEventListener("selectionchange", onChange);
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("scroll", onChange, { capture: true });
      document.removeEventListener("pointerup", onUp);
      document.removeEventListener("pointercancel", onUp);
    };
  }, [frame]);

  if (!menu) return null;

  const choose = (action: (passage: PlacedPassage) => void) => () => {
    choosing.current = false;
    window.getSelection()?.removeAllRanges();
    setMenu(null);
    action(menu.passage);
  };

  const who = whoIs(menu.passage.quote);
  const open = (drawer: Drawer) => choose((passage) => onOpen(passage, menu.at, drawer));

  return (
    <MarkMenu
      label="Selected text"
      at={menu.at}
      onPress={() => {
        choosing.current = true;
      }}
      onColor={(color) => choose((passage) => onHighlight(passage, color))()}
      drawer={
        who.length > 0 && (
          <WhoDrawer
            key={menu.passage.quote}
            entries={who}
            chapterLabel={chapterLabel}
            onOpen={(entry) => choose(() => onOpenProfile(entry))()}
          />
        )
      }
    >
      <MarkAction onClick={choose(onNote)}>Note</MarkAction>
      <MarkAction onClick={open("assign")}>Add to…</MarkAction>
      {who.length === 0 && lookupFor(menu.passage.quote) && <MarkAction onClick={open("define")}>Define</MarkAction>}
      <MarkAction onClick={choose(onAsk)}>Ask</MarkAction>
    </MarkMenu>
  );
}
