"use client";

import { useMode } from "@/lib/use-settings";
import { ModeIcon } from "../ModePicker";
import { BackgroundField, ModeField } from "../settings/fields";

/** Reading modes and the leaves, for pages that aren't the book itself. */
export function LooksMenu() {
  return (
    <>
      <button
        type="button"
        popoverTarget="looks"
        aria-label="Colors and background"
        className="btn-soft w-11 shrink-0 px-0"
      >
        <ModeIcon mode={useMode()} />
      </button>
      <div
        id="looks"
        popover="auto"
        className="story-menu fixed inset-auto top-16 right-4 m-0 w-88 max-w-[calc(100vw-2rem)] space-y-4 rounded-xl border border-line bg-panel p-5 text-ink shadow-xl sm:right-6"
      >
        <ModeField />
        <BackgroundField />
      </div>
    </>
  );
}
