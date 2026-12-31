"use client";

import { type ReactNode, useEffect, useState } from "react";
import { discardDraft, type Draft, isPassage, useDrafts } from "@/lib/drafts";
import type { Source } from "@/lib/types";
import { endOffer, useOffer } from "@/lib/undo";
import { CrossIcon } from "./icons";

const SHOWN_FOR = 12_000;

/** Offers to bring back what was just thrown away. */
export function UndoNotice() {
  const offer = useOffer();
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (!offer || held) return;
    const timer = setTimeout(endOffer, SHOWN_FOR);
    return () => clearTimeout(timer);
  }, [offer, held]);
  return (
    <div role="status" className="contents">
      {offer && (
        <Bar onHold={setHeld} label="Dismiss" onClose={endOffer}>
          <span className="line-clamp-2 min-w-0 wrap-break-word">{offer.label}</span>
          <button
            className="min-h-11 shrink-0 rounded-lg px-3 font-semibold hover:underline"
            onClick={() => {
              void offer.undo();
              endOffer();
            }}
          >
            Undo
          </button>
        </Bar>
      )}
    </div>
  );
}

/** Says that a note on some words was left half-written, and goes back to it. */
export function DraftNotice({
  bookId,
  open,
  onContinue,
}: {
  bookId: string;
  /** The one being written now, which needs no reminder. */
  open: string | null;
  onContinue: (passage: Source) => void;
}) {
  const offer = useOffer();
  const latest = Object.entries(useDrafts())
    .filter((d): d is [string, Draft & { passage: Source }] => isPassage(bookId, d[0]) && !!d[1].passage)
    .sort((a, b) => b[1].at - a[1].at)[0];
  // One thing at a time. Taking something back is only offered for a moment.
  if (!latest || latest[0] === open || open !== null || offer) return null;
  const [key, { passage }] = latest;
  return (
    <div role="status" className="contents">
      <Bar label="Discard this note" onClose={() => discardDraft(key, "Note discarded")}>
        <span className="min-w-0 truncate">
          Unsaved note<span className="max-sm:hidden"> on “{passage.quote}”</span>
        </span>
        <button
          className="min-h-11 shrink-0 rounded-lg px-3 font-semibold text-leaf hover:underline"
          onClick={() => onContinue(passage)}
        >
          Continue
        </button>
      </Bar>
    </div>
  );
}

function Bar({
  label,
  onClose,
  onHold,
  children,
}: {
  label: string;
  onClose: () => void;
  onHold?: (held: boolean) => void;
  children: ReactNode;
}) {
  return (
    <div
      className="fixed bottom-34 left-1/2 z-40 flex w-max max-w-[calc(100%-1.5rem)] -translate-x-1/2 items-center gap-1 rounded-lg border border-edge bg-panel py-0.5 pr-0.5 pl-4 text-ink shadow-lg sm:bottom-20 sm:max-w-md"
      onPointerEnter={() => onHold?.(true)}
      onPointerLeave={() => onHold?.(false)}
    >
      {children}
      <button
        aria-label={label}
        title={label}
        className="grid size-11 shrink-0 place-items-center rounded-lg text-muted hover:bg-shell hover:text-ink"
        onClick={onClose}
      >
        <CrossIcon />
      </button>
    </div>
  );
}
