"use client";

import { useEffect, useState } from "react";
import { db } from "@/lib/db";
import type { Change } from "@/lib/tidy";

/** Long enough to notice, read and decide. It waits while you're pointing at it or have tabbed to it. */
const SHOWN_FOR = 20_000;

interface Props {
  change: Change;
  /** The bar only counts down while it can be seen. */
  visible: boolean;
  save: (change: () => Promise<unknown>) => Promise<boolean>;
  onGone: () => void;
  /** Shows where it went, if it's somewhere else. */
  onView?: () => void;
}

/** Says what just changed, and lets the reader take it back or put it back again. */
export function UndoBar({ change, visible, save, onGone, onView }: Props) {
  const [undone, setUndone] = useState(false);
  const [held, setHeld] = useState(false);

  useEffect(() => {
    if (!visible || held) return;
    const timer = setTimeout(onGone, SHOWN_FOR);
    return () => clearTimeout(timer);
  }, [visible, held, undone, onGone]);

  async function flip() {
    const [from, to] = undone ? [change.before, change.after] : [change.after, change.before];
    const saved = await save(() =>
      db.transaction("rw", db.notes, async () => {
        await db.notes.bulkDelete(from.map((n) => n.id));
        await db.notes.bulkPut(to);
      }),
    );
    if (saved) setUndone(!undone);
  }

  return (
    <div
      className="flex items-center gap-1 rounded-lg border border-edge bg-notice py-1 pr-1 pl-4 shadow-lg"
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      // Clicking a button focuses it too, but only the keyboard means someone is still on it.
      onFocus={(e) => setHeld(e.target.matches(":focus-visible"))}
      onBlur={() => setHeld(false)}
    >
      <p className="line-clamp-3 min-w-0 flex-1 py-1.5 wrap-break-word">
        {undone && <span className="font-semibold">Undone: </span>}
        {change.label}
      </p>
      {onView && !undone && (
        <button className="min-h-11 shrink-0 rounded-lg px-3 font-semibold hover:underline" onClick={onView}>
          View
        </button>
      )}
      <button className="min-h-11 shrink-0 rounded-lg px-3 font-semibold hover:underline" onClick={() => void flip()}>
        {undone ? "Redo" : "Undo"}
      </button>
      <button
        aria-label="Dismiss"
        className="flex size-11 shrink-0 items-center justify-center rounded-lg hover:bg-shell"
        onClick={onGone}
      >
        <svg width="12" height="12" viewBox="0 0 12 12" stroke="currentColor" strokeWidth="2" aria-hidden>
          <path d="M1 1l10 10M11 1L1 11" />
        </svg>
      </button>
    </div>
  );
}
