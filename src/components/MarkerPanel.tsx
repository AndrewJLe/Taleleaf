"use client";

import { type ReactNode, useRef } from "react";
import { Bookmark } from "./Bookmark";

interface Props {
  /** The line under the page, which opens the panel. */
  children: ReactNode;
  chapterTitle: string;
  /** How much of the book has been read, from 0 to 100. */
  percent: number;
  onThisPage: boolean;
  onGo: () => void;
  onMoveHere: () => void;
}

/** Shows how far you've read, and lets you go there or correct it. */
export function MarkerPanel({ children, chapterTitle, percent, onThisPage, onGo, onMoveHere }: Props) {
  const panel = useRef<HTMLDivElement>(null);

  // Close first. The buttons go away once the marker is on this page.
  const choose = (action: () => void) => {
    panel.current?.hidePopover();
    action();
  };

  return (
    <div className="min-w-0">
      <button
        type="button"
        popoverTarget="reading-marker"
        className="flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm text-muted hover:text-ink hover:underline"
      >
        <Bookmark filled={onThisPage} />
        <span aria-live="polite">{children}</span>
        <span className="sr-only">Reading marker</span>
      </button>
      <div
        ref={panel}
        id="reading-marker"
        popover="auto"
        className="fixed inset-auto bottom-20 left-1/2 m-0 w-88 max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-xl border border-line bg-panel p-5 text-ink shadow-xl"
      >
        <h2 className="font-semibold">Reading marker</h2>
        <p className="mt-1.5">
          {percent === 100
            ? "You’ve finished this book."
            : `You’ve read ${percent}% of the book, up to “${chapterTitle}”.`}
        </p>
        <p className="mt-1.5 text-sm text-muted">
          It moves as you turn pages. Skipping ahead doesn’t move it unless you say you’ve read that far.
        </p>
        {onThisPage ? (
          <p className="mt-4 font-semibold text-leaf">It’s on this page.</p>
        ) : (
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" className="btn-main px-4" onClick={() => choose(onGo)}>
              Go to marker
            </button>
            <button type="button" className="btn-plain px-4" onClick={() => choose(onMoveHere)}>
              Move it here
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
