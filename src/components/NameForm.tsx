"use client";

import { useEffect, useRef } from "react";
import { LONGEST } from "@/lib/limits";

/** A box for a folder's name. Clicking away saves it too. */
export function NameForm({
  name,
  onSave,
  onCancel,
}: {
  name: string;
  onSave: (name: string) => void;
  onCancel: () => void;
}) {
  const box = useRef<HTMLInputElement>(null);
  /** So that Escape isn't followed by saving. */
  const over = useRef(false);
  useEffect(() => {
    box.current?.focus();
    box.current?.select();
  }, []);
  const finish = (then: () => void) => {
    if (over.current) return;
    over.current = true;
    then();
  };
  return (
    <form
      className="flex items-center gap-2 px-2.5 py-1.5"
      onSubmit={(e) => {
        e.preventDefault();
        finish(() => onSave(box.current!.value));
      }}
    >
      <input
        ref={box}
        aria-label="Folder name"
        defaultValue={name}
        maxLength={LONGEST.folder}
        className="min-h-10.5 min-w-0 flex-1 field px-3 font-semibold"
        onKeyDown={(e) => {
          if (e.key !== "Escape") return;
          e.stopPropagation();
          finish(onCancel);
        }}
        onBlur={() => finish(() => onSave(box.current!.value))}
      />
      <button className="btn-main min-h-10.5 px-3.5" onPointerDown={(e) => e.preventDefault()}>
        Save
      </button>
    </form>
  );
}
