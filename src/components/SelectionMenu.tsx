"use client";

import { type RefObject, useEffect, useState } from "react";
import type { Passage } from "@/lib/selection";

interface Props {
  frame: RefObject<HTMLElement | null>;
  /** Reads the current selection, or null when no book text is selected. */
  read: () => Passage | null;
  onHighlight: (passage: Passage) => void;
  onNote: (passage: Passage) => void;
  onAsk: (passage: Passage) => void;
}

const WIDTH = 270;
const HEIGHT = 44;

/** The small menu that appears by selected text. */
export function SelectionMenu({ frame, read, onHighlight, onNote, onAsk }: Props) {
  const [menu, setMenu] = useState<{ passage: Passage; left: number; top: number } | null>(null);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let pressing = false;

    const update = () => {
      const passage = read();
      const box = frame.current?.getBoundingClientRect();
      const selection = window.getSelection();
      if (!passage || !box || !selection?.rangeCount) {
        setMenu(null);
        return;
      }
      // Only the lines on this page. The rest of the chapter sits out of sight to the side.
      const lines = [...selection.getRangeAt(0).getClientRects()].filter(
        (r) => r.width > 0 && r.left < box.right && r.right > box.left,
      );
      const first = lines[0];
      const last = lines.at(-1);
      if (!first || !last) {
        setMenu(null);
        return;
      }
      // Phones show their own menu above the selection, so go below it there.
      const touch = window.matchMedia("(pointer: coarse)").matches;
      const above = first.top - HEIGHT - 8;
      const top = touch || above < box.top - 40 ? Math.min(last.bottom + (touch ? 24 : 8), box.bottom - HEIGHT) : above;
      const middle = (Math.max(first.left, box.left) + Math.min(first.right, box.right)) / 2;
      setMenu({
        passage,
        top,
        left: Math.max(8, Math.min(middle - WIDTH / 2, window.innerWidth - WIDTH - 8)),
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
      later(0);
    };

    document.addEventListener("selectionchange", onChange);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("pointerup", onUp);
    document.addEventListener("pointercancel", onUp);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("selectionchange", onChange);
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("pointerup", onUp);
      document.removeEventListener("pointercancel", onUp);
    };
  }, [frame, read]);

  if (!menu) return null;

  const choose = (action: (passage: Passage) => void) => () => {
    window.getSelection()?.removeAllRanges();
    setMenu(null);
    action(menu.passage);
  };

  return (
    <div
      role="toolbar"
      aria-label="Selected text"
      // Pressing a button would otherwise clear the selection first.
      onPointerDown={(e) => e.preventDefault()}
      onMouseDown={(e) => e.preventDefault()}
      className="fixed z-20 flex overflow-hidden rounded-lg bg-ink text-page shadow-xl"
      style={{ left: menu.left, top: menu.top, width: WIDTH, height: HEIGHT }}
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
