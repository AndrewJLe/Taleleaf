"use client";

import {
  type ReactNode,
  type Ref,
  useContext,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import type { Color } from "@/lib/colors";
import { BookId, useThemes } from "@/lib/use-themes";
import { openThemeEditor } from "./ThemeEditor";

/** The words a menu belongs to: their middle, top and bottom. Null puts it at the bottom of the screen. */
export type MenuSpot = { middle: number; top: number; bottom: number } | null;

/** How much of a phone's screen has to be left over its keyboard for Spring to stand on what's being written. */
const ROOMY = 460;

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
  /** What's open under the buttons. */
  drawer?: ReactNode;
  /** Something about the words, over the buttons. */
  about?: ReactNode;
  /** The top and bottom of the words on a touch screen, so that this keeps off them. */
  words?: { top: number; bottom: number };
}

/** The colours and actions for some words in the book, whether just selected or already highlighted. */
export function MarkMenu({ ref, label, at, color, onColor, onPress, children, drawer, about, words }: Props) {
  const menu = useRef<HTMLDivElement>(null);
  const space = useKeyboardSpace(at === null);
  // A phone's keyboard leaves room for what's being written and a little of the page, but not for the buttons too.
  const typing = space > 0 && !!drawer;
  const left = typing ? window.innerHeight - space : 0;
  const { inks, labelOf } = useThemes();
  const bookId = useContext(BookId);
  const ids = inks.map((i) => i.id);
  // A highlight can have a colour from another theme, or one that's been taken away.
  const colors = color === undefined || ids.includes(color) ? ids : [...ids, color];
  useImperativeHandle(ref, () => menu.current!);

  // Below the words, or above when there's no room, and never off the screen. It's as wide as what's in it, so it
  // has to be measured first.
  useLayoutEffect(() => {
    const el = menu.current;
    if (!el || !at) return;
    const place = () => {
      const { offsetWidth: width, offsetHeight: height } = el;
      const below = at.bottom + 8;
      const lowest = window.innerHeight - height - 8;
      // Where it fits neither above nor below, it covers a little of the words rather than leave the screen.
      const top = below <= lowest ? below : at.top - height - 8 >= 8 ? at.top - height - 8 : Math.max(8, lowest);
      const left = Math.max(8, Math.min(at.middle - width / 2, window.innerWidth - width - 8));
      el.style.top = `${top}px`;
      el.style.left = `${left}px`;
    };
    place();
    // What's under the buttons can take a moment to arrive.
    const watcher = new ResizeObserver(place);
    watcher.observe(el);
    return () => watcher.disconnect();
  }, [at]);

  // At the bottom of a touch screen, unless that would hide more of the words than the top would.
  const [above, setAbove] = useState(false);
  const { top, bottom } = words ?? {};
  useLayoutEffect(() => {
    const el = menu.current;
    if (!el || top === undefined || bottom === undefined) return setAbove(false);
    const place = () => {
      const gap = window.matchMedia("(min-width: 640px)").matches ? 24 : 0;
      const height = el.offsetHeight + gap;
      const hidden = bottom - (window.innerHeight - height);
      setAbove(hidden > 0 && height - top < hidden);
    };
    place();
    const watcher = new ResizeObserver(place);
    watcher.observe(el);
    return () => watcher.disconnect();
  }, [top, bottom]);

  return (
    <div
      ref={menu}
      role="toolbar"
      aria-label={label}
      data-tight={(typing && left < ROOMY) || undefined}
      // Pressing a button would otherwise clear the selection first.
      onPointerDown={(e) => {
        onPress?.();
        if (!isField(e.target)) e.preventDefault();
      }}
      onMouseDown={(e) => {
        if (!isField(e.target)) e.preventDefault();
      }}
      className={`mark-menu z-30 overflow-hidden border-edge bg-panel text-ink select-none ${
        at
          ? `fixed top-0 left-0 w-max rounded-[14px] border shadow-xl ${drawer ? "min-w-[min(410px,calc(100vw-16px))]" : ""}`
          : `sm:fixed sm:inset-x-auto sm:left-1/2 sm:w-[26rem] sm:-translate-x-1/2 sm:rounded-[18px] sm:border ${
              above
                ? "fixed inset-x-0 top-0 rounded-b-[18px] border-b shadow-[0_10px_34px_rgb(0_0_0/0.2)] sm:top-6"
                : "absolute inset-x-0 bottom-0 rounded-t-[18px] border-t shadow-[0_-10px_34px_rgb(0_0_0/0.2)] sm:bottom-6"
            }`
      }`}
      style={space > 0 ? { transform: `translateY(-${space}px)` } : undefined}
    >
      {about}
      <div
        hidden={typing}
        className={`flex items-center [[hidden]]:hidden ${
          at
            ? "min-h-13 pr-2 pl-2.5" // No taller than the bars it covers, so that it stays off the text.
            : "flex-wrap px-2.5 py-1.5"
        }`}
      >
        <div
          role="group"
          aria-label="Highlight color"
          className={`flex ${at ? "" : `w-full flex-wrap ${colors.length > 6 ? "" : "justify-around"}`}`}
        >
          {colors.map((c) => (
            <button
              key={c}
              title={labelOf(c)}
              aria-label={`Highlight ${labelOf(c).toLowerCase()}`}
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
          <button
            title="Highlight themes and colors"
            aria-label="Highlight themes and colors"
            className={`flex items-center justify-center text-muted hover:text-ink ${at ? "h-11 w-8" : "h-12 w-13"}`}
            onClick={() => openThemeEditor(bookId)}
          >
            <span
              aria-hidden
              className={`color-wheel rounded-full ring-1 ring-edge ${at ? "size-[23px]" : "size-7.5"}`}
            />
          </button>
        </div>
        {at && <span className="mr-[7px] ml-1.5 h-[26px] w-px shrink-0 bg-line" />}
        <div className={`flex flex-1 items-center ${at ? "" : "flex-wrap"}`}>{children}</div>
      </div>
      {drawer && (
        // Only as wide as the buttons make it.
        <div
          className="max-h-[min(24rem,55dvh)] w-0 min-w-full overflow-y-auto overscroll-contain border-t border-line px-4.5 py-4 [scrollbar-width:thin]"
          style={typing ? { maxHeight: left - 24 } : undefined}
        >
          {drawer}
        </div>
      )}
    </div>
  );
}

/** One of the actions beside the colours. */
export function MarkAction({
  danger,
  open,
  onClick,
  children,
}: {
  danger?: boolean;
  /** Whether what it opens is showing, if it opens something. */
  open?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      aria-expanded={open}
      className={`min-h-10 rounded-lg px-[11px] font-semibold whitespace-nowrap hover:bg-shell aria-expanded:bg-shell pointer-coarse:min-h-11.5 pointer-coarse:flex-1 ${danger ? "text-danger" : ""}`}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

/** Pressing a box to type in has to move the cursor there. */
const isField = (target: EventTarget) => target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement;

/** How much of the bottom of the screen a phone's keyboard covers. */
export function useKeyboardSpace(on: boolean): number {
  const [space, setSpace] = useState(0);
  useEffect(() => {
    const seen = window.visualViewport;
    if (!on || !seen) return;
    const look = () => setSpace(Math.max(0, Math.round(window.innerHeight - seen.height - seen.offsetTop)));
    seen.addEventListener("resize", look);
    seen.addEventListener("scroll", look);
    return () => {
      seen.removeEventListener("resize", look);
      seen.removeEventListener("scroll", look);
    };
  }, [on]);
  return space;
}
