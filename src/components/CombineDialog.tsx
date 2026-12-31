"use client";

import { useEffect, useRef, useState } from "react";
import type { Keep } from "@/lib/tidy";
import type { Source } from "@/lib/types";
import { KeepHighlights } from "./KeepHighlights";

/** Asks which highlights to keep before combining notes by hand. */
export function CombineDialog({
  count,
  passages,
  over,
  onCombine,
  onCancel,
}: {
  count: number;
  passages: Source[];
  /** How many characters too long they'd be together. */
  over: number;
  onCombine: (keep: Keep) => void;
  onCancel: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [keep, setKeep] = useState<Keep>("all");

  useEffect(() => {
    const el = dialog.current;
    el?.showModal();
    return () => el?.close();
  }, []);

  return (
    <dialog
      ref={dialog}
      aria-labelledby="combine-title"
      onCancel={(e) => {
        e.preventDefault();
        onCancel();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
      className="m-auto w-[460px] max-w-[calc(100vw-2rem)] rounded-2xl bg-panel p-0 text-ink shadow-2xl backdrop:bg-black/50"
    >
      <div className="p-6">
        <h2 id="combine-title" className="text-xl font-semibold">
          Combine {count} notes into one?
        </h2>
        <p className="mt-2">
          {over > 0
            ? `Together they’d be ${over.toLocaleString()} ${over === 1 ? "character" : "characters"} too long for one note. Choose fewer, or shorten one first.`
            : "Your words stay as they are, one note after the other."}
        </p>
        {over === 0 && passages.length > 1 && (
          <div className="mt-4">
            <KeepHighlights passages={passages} value={keep} onChange={setKeep} />
          </div>
        )}
        <div className="mt-5 flex flex-wrap gap-2">
          {over === 0 && (
            <button autoFocus className="btn-main" onClick={() => onCombine(keep)}>
              Combine
            </button>
          )}
          <button autoFocus={over > 0} className="btn-plain" onClick={onCancel}>
            Cancel
          </button>
        </div>
      </div>
    </dialog>
  );
}
