"use client";

import { type ReactNode, type Ref, useImperativeHandle, useLayoutEffect, useRef } from "react";
import { COLORS, type Color } from "@/lib/colors";

/** The words a menu belongs to: their middle, top and bottom. Null puts it at the bottom of the screen. */
export type MenuSpot = { middle: number; top: number; bottom: number } | null;

/** Where some words are on screen, if they are. `box` is the part of the screen that shows the book. */
export function spotBeside(lines: DOMRect[], box: DOMRect): MenuSpot | undefined {
  // Only the lines on screen. The rest of the chapter sits out of sight.
  const shown = lines.filter(
    (r) => r.width > 0 && r.left < box.right && r.right > box.left && r.top < box.bottom && r.bottom > box.top,
  );
  const first = shown[0];
  const last = shown.at(-1);
  if (!first || !last) return undefined;
  if (window.matchMedia("(pointer: coarse)").matches) return null;
  return {
    middle: (Math.max(last.left, box.left) + Math.min(last.right, box.right)) / 2,
    top: first.top,
    bottom: last.bottom,
  };
}

interface Props {
  ref?: Ref<HTMLDivElement>;
  label: string;
  at: MenuSpot;
  /** The colour it has already. */
  color?: Color;
  onColor: (color: Color) => void;
  /** Called before a press does anything else. */
  onPress?: () => void;
  children: ReactNode;
}

/** The colours and actions for some words in the book, whether just selected or already highlighted. */
export function MarkMenu({ ref, label, at, color, onColor, onPress, children }: Props) {
  const menu = useRef<HTMLDivElement>(null);
  useImperativeHandle(ref, () => menu.current!);

  // Below the words, or above when there's no room, and never off the screen. It's as wide as what's in it, so it
  // has to be measured first.
  useLayoutEffect(() => {
    const el = menu.current;
    if (!el || !at) return;
    const { offsetWidth: width, offsetHeight: height } = el;
    const below = at.bottom + 8;
    const top = below + height > window.innerHeight - 8 ? Math.max(8, at.top - height - 8) : below;
    const left = Math.max(8, Math.min(at.middle - width / 2, window.innerWidth - width - 8));
    el.style.top = `${top}px`;
    el.style.left = `${left}px`;
  });

  return (
    <div
      ref={menu}
      role="toolbar"
      aria-label={label}
      // Pressing a button would otherwise clear the selection first.
      onPointerDown={(e) => {
        e.preventDefault();
        onPress?.();
      }}
      onMouseDown={(e) => e.preventDefault()}
      className={`mark-menu z-30 flex items-center border-edge bg-panel text-ink select-none ${
        at
          ? "fixed top-0 left-0 min-h-[54px] w-max rounded-[14px] border pr-2 pl-2.5 shadow-xl"
          : "absolute inset-x-0 bottom-0 flex-wrap rounded-t-[18px] border-t px-2.5 pt-2.5 pb-3 shadow-[0_-10px_34px_rgb(0_0_0/0.2)] sm:fixed sm:inset-x-auto sm:bottom-6 sm:left-1/2 sm:w-[26rem] sm:-translate-x-1/2 sm:rounded-[18px] sm:border"
      }`}
    >
      <div role="group" aria-label="Highlight color" className={`flex ${at ? "" : "w-full justify-around pb-1.5"}`}>
        {COLORS.map((c) => (
          <button
            key={c}
            title={name(c)}
            aria-label={`Highlight ${c}`}
            aria-pressed={c === color}
            className={`group flex items-center justify-center ${at ? "h-11 w-9" : "h-12 w-13"}`}
            onClick={() => onColor(c)}
          >
            <span
              data-color={c}
              className={`mark-dot flex items-center justify-center rounded-full border-2 transition-transform duration-150 group-hover:scale-112 motion-reduce:transition-none ${at ? "size-[25px]" : "size-8"}`}
            >
              {c === color && (
                <svg width="12" height="10" viewBox="0 0 12 10" fill="none" aria-hidden>
                  <path
                    d="M1.5 5.2l3 3 6-6.7"
                    stroke="currentColor"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              )}
            </span>
          </button>
        ))}
      </div>
      {at && <span className="mr-[7px] ml-1.5 h-[26px] w-px shrink-0 bg-line" />}
      <div className="flex flex-1 items-center">{children}</div>
    </div>
  );
}

/** One of the actions beside the colours. */
export function MarkAction({
  danger,
  onClick,
  children,
}: {
  danger?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      className={`min-h-10 rounded-lg px-[11px] font-semibold whitespace-nowrap hover:bg-shell pointer-coarse:min-h-11.5 pointer-coarse:flex-1 ${danger ? "text-danger" : ""}`}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

const name = (color: Color) => color[0]!.toUpperCase() + color.slice(1);
