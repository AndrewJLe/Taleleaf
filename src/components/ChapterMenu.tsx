"use client";

import { shortName } from "@/lib/story";
import { type KeyboardEvent, useRef } from "react";
import { Bookmark } from "./Bookmark";

interface Props {
  titles: string[];
  current: number;
  /** Where you are in the current chapter, such as "Page 4 of 14". */
  position: string;
  /** The chapter that holds the reading marker. */
  marked: number;
  onPick: (chapter: number) => void;
}

/** The list of chapters, showing which one you're on and how far you've read. */
export function ChapterMenu({ titles, current, position, marked, onPick }: Props) {
  const panel = useRef<HTMLDivElement>(null);

  function onKeyDown(event: KeyboardEvent) {
    const step = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const items = [...(panel.current?.querySelectorAll("button") ?? [])];
    items[items.indexOf(document.activeElement as HTMLButtonElement) + step]?.focus();
  }

  return (
    <>
      <button
        type="button"
        popoverTarget="chapters"
        title={titles[current]}
        className="btn-quiet min-w-0 flex-1 justify-between gap-2 font-normal max-sm:px-2 sm:max-w-44"
      >
        <span className="sr-only">Chapters. Now on</span>
        <span className="truncate">{shortName(titles[current] ?? "")}</span>
        <svg width="12" height="8" viewBox="0 0 12 8" aria-hidden className="shrink-0">
          <path d="M1 1.5l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      </button>
      <div
        ref={panel}
        id="chapters"
        popover="auto"
        onKeyDown={onKeyDown}
        onToggle={(e) => {
          if (e.newState !== "open") return;
          const here = panel.current?.querySelector<HTMLElement>("[aria-current]");
          here?.scrollIntoView({ block: "center" });
          here?.focus({ preventScroll: true });
        }}
        className="fixed inset-auto top-16 right-4 m-0 max-h-[min(70dvh,36rem)] w-96 max-w-[calc(100vw-2rem)] overflow-y-auto overscroll-contain rounded-xl border border-line bg-panel py-2 text-ink shadow-xl sm:right-6"
      >
        {marked < titles.length - 1 && (
          <p className="px-4 pt-1.5 pb-2 text-sm text-muted">Names stay hidden until you reach them.</p>
        )}
        <ol>
          {titles.map((title, i) => {
            const here = i === current;
            return (
              <li key={i}>
                <button
                  type="button"
                  aria-current={here ? "location" : undefined}
                  onClick={() => {
                    panel.current?.hidePopover();
                    if (!here) onPick(i);
                  }}
                  className={`flex w-full items-center gap-3 px-4 py-2.5 text-left -outline-offset-3 hover:bg-shell ${here ? "bg-shell" : ""}`}
                >
                  <span className="min-w-0 flex-1">
                    <span className={`block ${here ? "font-semibold" : i > marked ? "text-muted" : ""}`}>{title}</span>
                    {here && <span className="block text-sm text-leaf">You’re here · {position}</span>}
                    {i === marked && !here && <span className="block text-sm text-muted">You’ve read up to here</span>}
                  </span>
                  {i === marked && <Bookmark filled />}
                  {i < marked && <span className="shrink-0 text-sm text-muted">Read</span>}
                </button>
              </li>
            );
          })}
        </ol>
      </div>
    </>
  );
}
