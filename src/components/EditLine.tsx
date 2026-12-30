"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";
import { discardDraft, useDraft } from "@/lib/drafts";
import { PencilIcon } from "./icons";

interface Props {
  /** What's shown until it's clicked. */
  children: ReactNode;
  /** What it says now, to start from. */
  value: string;
  label: string;
  title: string;
  most: number;
  draft: string;
  /** Whether it's the reader's, so that it can be reset. */
  changed: boolean;
  editing?: boolean;
  /** Takes over what happens when it's clicked. */
  onEdit?: () => void;
  /** Nothing goes back to the guide's. */
  onSave: (text: string) => void;
  className?: string;
}

/** A line of the guide's that the reader can click to write their own instead. */
export function EditLine({
  children,
  value,
  label,
  title,
  most,
  changed,
  editing = false,
  onEdit,
  onSave,
  ...of
}: Props) {
  const [open, setOpen] = useState(editing);
  const box = useRef<HTMLInputElement>(null);
  const draft = useDraft(of.draft, value);
  useEffect(() => {
    if (!open) return;
    box.current?.focus({ preventScroll: true });
    box.current?.select();
  }, [open]);

  const save = (text: string) => {
    draft.done();
    onSave(text);
    setOpen(false);
  };
  const reset = (className: string) =>
    changed && (
      <button
        type="button"
        title="Go back to what the guide says"
        className={`shrink-0 rounded-md px-1.5 text-sm font-normal text-muted hover:text-ink hover:underline ${className}`}
        onClick={() => save("")}
      >
        Reset
      </button>
    );

  if (!open) {
    return (
      <span className="reveal flex max-w-full items-baseline gap-1">
        <button
          title={title}
          className={`-mx-1.5 inline-flex min-w-0 items-start gap-2 rounded-md px-1.5 text-left hover:bg-shell ${of.className ?? ""}`}
          onClick={() => (onEdit ? onEdit() : setOpen(true))}
        >
          {children}
          {draft.unsaved ? (
            <span className="shrink-0 self-center font-sans text-sm font-semibold text-leaf">Unsaved</span>
          ) : (
            <span className="on-hover shrink-0 self-center text-muted">
              <PencilIcon size={15} />
            </span>
          )}
        </button>
        {reset("on-hover")}
      </span>
    );
  }
  return (
    <form
      className="my-1.5"
      onSubmit={(e) => {
        e.preventDefault();
        save(draft.text);
      }}
    >
      <input
        ref={box}
        aria-label={label}
        maxLength={most}
        value={draft.text}
        onChange={(e) => draft.write(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== "Escape") return;
          // What's written is kept, for coming back to.
          e.stopPropagation();
          setOpen(false);
        }}
        className="block min-h-10.5 w-full rounded-lg border border-edge bg-page px-3 font-sans text-[17px] font-normal tracking-normal text-ink"
      />
      <span className="mt-2 flex flex-wrap items-center gap-2 font-sans text-base tracking-normal">
        <button className="btn-main min-h-10 px-4">Save</button>
        <button
          type="button"
          className="btn-plain min-h-10 px-4"
          onClick={() => {
            discardDraft(of.draft, "Your change was discarded");
            setOpen(false);
          }}
        >
          Cancel
        </button>
        {reset("min-h-10")}
      </span>
    </form>
  );
}
