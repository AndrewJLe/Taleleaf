"use client";

import { useId, useRef, useState } from "react";
import type { GuideEntry } from "@/lib/guide";
import type { LeafLook } from "@/lib/types";
import { offerUndo } from "@/lib/undo";
import { PencilIcon } from "../icons";
import { Leaf } from "../Leaf";
import { LeafFields } from "../LeafFields";

/** Someone's leaf, which opens to change its shape, colour and letters. */
export function LeafEditor({ entry, onChange }: { entry: GuideEntry; onChange: (look: LeafLook) => void }) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const saved = entry.leaf ?? {};
  /** What it's being changed to. Null while it isn't. */
  const [trying, setTrying] = useState<LeafLook | null>(null);
  const look = trying ?? saved;
  const changed = trying !== null && JSON.stringify(trying) !== JSON.stringify(saved);
  const close = (then?: () => void) => {
    then?.();
    setTrying(null);
    menu.current?.hidePopover();
  };

  return (
    <>
      <button
        ref={button}
        type="button"
        popoverTarget={id}
        aria-label={`Change the leaf for ${entry.name}`}
        title="Change this leaf"
        className="reveal relative shrink-0 rounded-xl"
      >
        <Leaf entry={{ ...entry, leaf: look }} size="large" />
        <span className="on-hover absolute -right-1.5 -bottom-1.5 grid size-6.5 place-items-center rounded-full border border-line bg-panel text-muted shadow-sm">
          <PencilIcon size={13} />
        </span>
      </button>
      <div
        ref={menu}
        id={id}
        popover="auto"
        role="dialog"
        aria-label={`Leaf for ${entry.name}`}
        onBeforeToggle={() => {
          const { bottom, left } = button.current!.getBoundingClientRect();
          const el = menu.current!;
          const width = Math.min(464, window.innerWidth - 16);
          el.style.left = `${Math.max(8, Math.min(left, window.innerWidth - width - 8))}px`;
          el.style.top = `${bottom + 10}px`;
          el.style.maxHeight = `${window.innerHeight - bottom - 20}px`;
        }}
        onToggle={(e) => {
          if (e.newState === "open") return setTrying(saved);
          // Clicking away isn't the same as cancelling.
          if (changed) offerUndo("Your leaf wasn’t saved", () => onChange(look));
          setTrying(null);
        }}
        className="story-menu fixed inset-auto m-0 w-[min(29rem,calc(100vw-1rem))] overflow-y-auto rounded-xl border border-line bg-panel p-4.5 text-ink shadow-xl"
      >
        {trying && (
          <>
            <LeafFields entry={entry} look={look} onChange={setTrying} />
            <div className="mt-4 flex items-center gap-2">
              <button
                type="button"
                className="btn-main min-h-10.5 px-5"
                disabled={!changed}
                onClick={() => close(() => onChange(look))}
              >
                Save
              </button>
              <button type="button" className="btn-plain min-h-10.5 px-4" onClick={() => close()}>
                Cancel
              </button>
              {Object.keys(look).length > 0 && (
                <button
                  type="button"
                  className="min-h-10 px-2 text-sm text-muted hover:text-ink hover:underline"
                  onClick={() => setTrying({})}
                >
                  Reset
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </>
  );
}
