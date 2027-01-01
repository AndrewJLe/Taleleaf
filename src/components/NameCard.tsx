"use client";

import { type ComponentProps, useEffect, useRef } from "react";
import { WhoDrawer } from "./PassageDrawers";

/** Who a name that was tapped belongs to, at the bottom of the screen until something else is touched. */
export function NameCard({
  onClose,
  ...who
}: { onClose: () => void } & Pick<
  ComponentProps<typeof WhoDrawer>,
  "bookId" | "entries" | "chapterLabel" | "lastSeen" | "onOpen" | "onFirst" | "onEdit"
>) {
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    const onDown = (e: Event) => {
      if (!(e.target instanceof Node && box.current?.contains(e.target))) close.current();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close.current();
    };
    box.current?.focus({ preventScroll: true });
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, []);
  return (
    <div
      ref={box}
      role="dialog"
      aria-label="Who this is"
      tabIndex={-1}
      className="mark-menu fixed inset-x-0 bottom-0 z-30 max-h-[60dvh] overflow-y-auto overscroll-contain rounded-t-[18px] border-t border-edge bg-panel px-4.5 py-4 text-ink shadow-[0_-10px_34px_rgb(0_0_0/0.2)] outline-none sm:inset-x-auto sm:bottom-6 sm:left-1/2 sm:w-[26rem] sm:-translate-x-1/2 sm:rounded-[18px] sm:border"
    >
      <WhoDrawer {...who} />
    </div>
  );
}
