"use client";

import { type RefObject, useEffect, useRef, useState } from "react";
import type { PlacedPassage } from "@/lib/selection";

interface Props {
  frame: RefObject<HTMLElement | null>;
  /** Reads the current selection, or null when no book text is selected. */
  read: () => PlacedPassage | null;
  onHighlight: (passage: PlacedPassage) => void;
  onNote: (passage: PlacedPassage) => void;
  onAsk: (passage: PlacedPassage) => void;
}

const WIDTH = 270;
const HEIGHT = 44;

/**
 * What to do with selected text. With a mouse it's a small menu by the selection. Phones and tablets show
 * their own menu there, which can't be turned off or moved, so on those ours takes the bottom of the screen.
 */
export function SelectionMenu({ frame, read, onHighlight, onNote, onAsk }: Props) {
  const [menu, setMenu] = useState<{ passage: PlacedPassage; at: { left: number; top: number } | null } | null>(null);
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
      // Only the lines on screen. The rest of the chapter sits out of sight.
      const lines = [...selection.getRangeAt(0).getClientRects()].filter(
        (r) => r.width > 0 && r.left < box.right && r.right > box.left && r.top < box.bottom && r.bottom > box.top,
      );
      const first = lines[0];
      const last = lines.at(-1);
      if (!first || !last) {
        setMenu(null);
        return;
      }
      if (window.matchMedia("(pointer: coarse)").matches) {
        setMenu({ passage, at: null });
        return;
      }
      const above = first.top - HEIGHT - 8;
      const middle = (Math.max(first.left, box.left) + Math.min(first.right, box.right)) / 2;
      setMenu({
        passage,
        at: {
          top: above < box.top - 40 ? Math.min(last.bottom + 8, box.bottom - HEIGHT) : above,
          left: Math.max(8, Math.min(middle - WIDTH / 2, window.innerWidth - WIDTH - 8)),
        },
      });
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

  return (
    <div
      role="toolbar"
      aria-label="Selected text"
      // Pressing a button would otherwise clear the selection first.
      onPointerDown={(e) => {
        e.preventDefault();
        choosing.current = true;
      }}
      onMouseDown={(e) => e.preventDefault()}
      className={`z-20 flex overflow-hidden bg-ink text-page select-none ${
        menu.at
          ? "fixed rounded-lg shadow-xl"
          : "absolute inset-0 sm:fixed sm:top-auto sm:right-auto sm:h-14 sm:bottom-6 sm:left-1/2 sm:w-96 sm:-translate-x-1/2 sm:rounded-xl sm:shadow-xl"
      }`}
      style={menu.at ? { ...menu.at, width: WIDTH, height: HEIGHT } : undefined}
    >
      <button className="flex-1 font-semibold hover:bg-page/15" onClick={choose(onHighlight)}>
        Highlight
      </button>
      <button className="flex-1 border-l border-page/25 font-semibold hover:bg-page/15" onClick={choose(onNote)}>
        Add note
      </button>
      <button className="flex-1 border-l border-page/25 font-semibold hover:bg-page/15" onClick={choose(onAsk)}>
        Ask
      </button>
    </div>
  );
}
