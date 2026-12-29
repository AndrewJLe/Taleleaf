"use client";

import { useId, useRef } from "react";
import { Chevron } from "./story/parts";

/** A button that opens a short list of ways to sort something. */
export function SortMenu<T extends string>({
  names,
  order,
  onChange,
}: {
  /** The ways to choose from, in the order they're listed. */
  names: Record<T, string>;
  order: T;
  onChange: (order: T) => void;
}) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  return (
    <>
      <button
        ref={button}
        type="button"
        popoverTarget={id}
        aria-label={`Sort: ${names[order]}`}
        className="btn-soft shrink-0 px-3.5"
      >
        {names[order]}
        <Chevron />
      </button>
      <div
        ref={menu}
        id={id}
        popover="auto"
        onBeforeToggle={() => {
          const { bottom, right } = button.current!.getBoundingClientRect();
          menu.current!.style.top = `${bottom + 8}px`;
          menu.current!.style.right = `${document.documentElement.clientWidth - right}px`;
        }}
        className="story-menu fixed inset-auto m-0 w-56 rounded-xl border border-line bg-panel p-1.5 text-ink shadow-xl"
      >
        {(Object.keys(names) as T[]).map((key) => (
          <button
            key={key}
            type="button"
            aria-pressed={key === order}
            className="grid w-full grid-cols-[1.4rem_1fr] rounded-lg px-3 py-2 text-left transition-colors hover:bg-tint"
            onClick={() => {
              onChange(key);
              menu.current?.hidePopover();
            }}
          >
            <span aria-hidden className="font-semibold text-leaf">
              {key === order && "✓"}
            </span>
            <span className="font-semibold">{names[key]}</span>
          </button>
        ))}
      </div>
    </>
  );
}
