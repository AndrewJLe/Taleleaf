"use client";

import { useEffect, useRef } from "react";
import { type Color, PLAIN } from "@/lib/colors";
import type { Source } from "@/lib/types";
import { MarkAction, MarkMenu, type MenuSpot } from "./MarkMenu";

interface Props {
  source: Source;
  at: MenuSpot;
  /** Whether something is written with it. */
  written: boolean;
  onColor: (color: Color) => void;
  onNote: () => void;
  onAsk: () => void;
  onDelete: () => void;
  onClose: () => void;
}

/** What to do with a highlight that was just clicked. */
export function HighlightMenu({ source, at, written, onColor, onNote, onAsk, onDelete, onClose }: Props) {
  const menu = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });

  useEffect(() => {
    const away = () => close.current();
    const onDown = (e: PointerEvent) => {
      if (!(e.target instanceof Node && menu.current?.contains(e.target))) away();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") away();
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    // The words it belongs to would move away from it.
    document.addEventListener("scroll", away, { capture: true, passive: true });
    window.addEventListener("resize", away);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("scroll", away, { capture: true });
      window.removeEventListener("resize", away);
    };
  }, []);

  const then = (action: () => void) => () => {
    onClose();
    action();
  };

  return (
    <MarkMenu ref={menu} label="Highlight" at={at} color={source.color ?? PLAIN} onColor={onColor}>
      <MarkAction onClick={then(onNote)}>{written ? "Edit note" : "Note"}</MarkAction>
      <MarkAction onClick={then(onAsk)}>Ask</MarkAction>
      <MarkAction danger onClick={then(onDelete)}>
        Delete
      </MarkAction>
    </MarkMenu>
  );
}
