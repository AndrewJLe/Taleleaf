"use client";

import { useId } from "react";
import { useMode } from "@/lib/use-settings";
import { ModeIcon } from "./ModePicker";
import { ModeField, SpringField, ThemeField } from "./settings/fields";

/** Reading modes and themes. */
export function LooksMenu() {
  // One can be on top of another, as with Story world and the book.
  const id = useId();
  return (
    <>
      <button
        type="button"
        popoverTarget={id}
        aria-label="Colors and theme"
        title="Colors and theme"
        className="btn-quiet w-11 shrink-0 px-0"
      >
        <ModeIcon mode={useMode()} />
      </button>
      <div
        id={id}
        popover="auto"
        className="story-menu fixed inset-auto top-16 right-4 m-0 w-88 max-w-[calc(100vw-2rem)] space-y-4 rounded-xl border border-line bg-panel p-5 text-ink shadow-xl sm:right-6"
      >
        <h2 className="text-lg font-semibold">Colors and theme</h2>
        <ModeField />
        <ThemeField />
        <SpringField />
      </div>
    </>
  );
}
