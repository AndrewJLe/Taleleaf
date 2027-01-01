"use client";

import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { stack, whichFit } from "@/lib/beside";
import { PLAIN } from "@/lib/colors";
import { boxAt } from "@/lib/pages";
import type { Note, Source } from "@/lib/types";
import { PageIcon } from "./icons";
import { useKeyboardSpace } from "./MarkMenu";
import { TagChip } from "./Tags";
import { tagsOf, useTags } from "@/lib/note-tags";
import "./side-notes.css";

/** A card's widest and narrowest, and the space on each side of it. */
const WIDE = 256;
const NARROW = 208;
const SPACE = 24;
const EDGE = 14;
/** A note shown only as a tab: beside the page, and in a phone's narrow margin. */
const TAB = 34;
const SLIM = 20;

export interface Beside {
  note: Note;
  source: Source;
}

interface Props {
  /** The notes on screen, in the book's order, each with the highlight it goes beside. */
  items: Beside[];
  /** Which side of the text these go on. With two pages, each has its notes on its own side. Otherwise all go right. */
  side?: "left" | "right";
  /** How wide the text may be, with both pages if there are two. */
  column: number;
  /** One page at a time, so nothing may go below it. Otherwise this moves along with the scroll. */
  paged: boolean;
  /** Changes whenever the text may have moved. */
  layout: unknown;
  onTuck: (note: Note, tucked: boolean) => void;
  onTuckAll: (tucked: boolean) => void;
  onEdit: (item: Beside) => void;
  onDelete: (item: Beside) => void;
}

interface Measured {
  /** The outer edge of the text, measured from the left, and how much space there is beyond it. */
  edge: number;
  room: number;
  limit: number;
  tops: Record<string, number>;
  heights: Record<string, number>;
  /** Those with more to say than is shown. */
  long: string[];
}

const keyOf = ({ note, source }: Beside) => `${note.id}:${source.chapter}:${source.start}`;

/** Notes in the margin, level with the words they're about. Where there's no room, each is a small tab. */
export function SideNotes({ items, side, column, paged, layout, onTuck, onTuckAll, onEdit, onDelete }: Props) {
  const left = side === "left";
  const layer = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<Measured | null>(null);
  /** A note opened from its tab where there's no room to leave it open. */
  const [peek, setPeek] = useState<string | null>(null);
  /** Notes being shown to the end. */
  const [whole, setWhole] = useState<string[]>([]);

  function measure() {
    const el = layer.current;
    const around = el?.parentElement;
    if (!el || !around) return;
    const { top } = el.getBoundingClientRect();
    const across = around.clientWidth;
    const text = Math.min(column, across - 48);
    const edge = (across + (left ? -text : text)) / 2;
    const middle = el.getBoundingClientRect().left + across / 2;
    const next: Measured = {
      edge,
      room: left ? edge : across - edge,
      limit: paged ? bottomOf(around, side, top) : Infinity,
      tops: {},
      heights: { ...size?.heights },
      long: [],
    };
    for (const item of items) {
      const text = around.querySelector<HTMLElement>(`[data-chapter="${item.source.chapter}"]`);
      const box = text && boxAt(text, item.source.start);
      if (box && (!side || box.left < middle === left)) next.tops[keyOf(item)] = Math.round(box.top - top);
    }
    for (const card of el.querySelectorAll<HTMLElement>("[data-card]")) {
      next.heights[card.dataset.card!] = card.offsetHeight;
      const words = card.querySelector("p")!;
      if (words.scrollHeight > words.clientHeight + 2) next.long.push(card.dataset.card!);
    }
    if (JSON.stringify(next) !== JSON.stringify(size)) setSize(next);
  }
  useLayoutEffect(measure);
  const latest = useRef(measure);
  useEffect(() => {
    latest.current = measure;
  });
  useEffect(() => {
    const again = () => latest.current();
    const watcher = new ResizeObserver(again);
    const around = layer.current!.parentElement!;
    watcher.observe(around);
    // In a scroll, the text can grow without its frame changing.
    if (around.lastElementChild) watcher.observe(around.lastElementChild);
    document.fonts.addEventListener("loadingdone", again);
    return () => {
      watcher.disconnect();
      document.fonts.removeEventListener("loadingdone", again);
    };
  }, [layout]);

  const roomy = size !== null && size.room >= SPACE + NARROW + EDGE;
  const slim = size !== null && size.room < TAB + 12;
  const tab = slim ? SLIM : TAB;
  const shown = items.filter((item) => size?.tops[keyOf(item)] !== undefined);
  const open = shown.map((item) => roomy && !item.note.tucked);
  const heights = shown.map((item, i) => (open[i] ? (size!.heights[keyOf(item)] ?? 96) : tab));
  const fits = whichFit(heights, tab, size?.limit ?? Infinity);
  const full = open.map((on, i) => on && fits[i]!);
  const tops = stack(
    shown.map((item, i) => ({
      top: size!.tops[keyOf(item)]! - (full[i] ? 10 : 3),
      height: full[i] ? heights[i]! : tab,
    })),
    size?.limit,
  );
  const width = Math.min(WIDE, (size?.room ?? 0) - SPACE - EDGE);
  /** From the text to a card or a tab, and where that puts its left edge. */
  const away = roomy ? SPACE : slim ? 2 : Math.min(SPACE, (size?.room ?? 0) - TAB) / 2;
  const startOf = (wide: number) => (size?.edge ?? 0) + (left ? -away - wide : away);
  const looking = shown.find((item) => keyOf(item) === peek);
  const anyFull = full.some(Boolean);

  // Going somewhere else in the book closes it.
  const gone = peek !== null && !looking;
  useEffect(() => {
    if (gone) setPeek(null);
  }, [gone]);

  return (
    <>
      {roomy && shown.length > 1 && (
        <div data-side className={`z-2 h-0 ${paged ? "absolute inset-x-0 top-0" : "sticky top-0 -mx-6"}`}>
          <button
            className="side-all absolute top-2 min-h-8 rounded-md bg-page/85 px-1.5 text-[15px] font-semibold text-leaf hover:underline"
            style={{ left: startOf(width) - 6 }}
            onClick={() => onTuckAll(anyFull)}
          >
            {anyFull ? "Minimize all" : "Show all notes"}
          </button>
        </div>
      )}
      <div
        ref={layer}
        data-side
        data-open={(anyFull && !left) || undefined}
        data-open-left={(anyFull && left) || undefined}
        role="group"
        aria-label={side ? `Notes beside the ${side} page` : "Notes beside the text"}
        className="pointer-events-none absolute inset-x-0 top-0 z-1 *:pointer-events-auto"
      >
        {shown.map((item, i) => {
          const key = keyOf(item);
          const { note, source } = item;
          const at = { top: tops[i], left: startOf(full[i] ? width : tab) };
          const words = { "data-color": source.color ?? PLAIN };
          const point = {
            onPointerEnter: () => pointAt(layer.current, note.id, true),
            onPointerLeave: () => pointAt(layer.current, note.id, false),
          };
          if (!full[i]) {
            return (
              <button
                key={`${key}:tab`}
                {...words}
                {...point}
                aria-label={`Show note: ${note.text}`}
                aria-expanded={peek === key}
                title={slim ? undefined : "Show note"}
                className="side-tab"
                style={{ ...at, width: tab, height: tab }}
                // Taller pages may have room for it. Where there's none, it's only shown for a moment.
                onClick={() => (note.tucked && roomy ? onTuck(note, false) : setPeek(peek === key ? null : key))}
              >
                <svg width={slim ? 10 : 16} height={slim ? 10 : 16} viewBox="0 0 17 16" fill="none" aria-hidden>
                  <path d="M3 4.2h11M3 8h11M3 11.8h6.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                </svg>
              </button>
            );
          }
          return (
            <article key={key} data-card={key} {...point} className="side-note reveal" style={{ ...at, width }}>
              <Words item={item} whole={whole.includes(key)}>
                <button
                  aria-label="Minimize note"
                  title="Minimize"
                  className="-mt-1.5 -mr-1 grid size-8 shrink-0 place-items-center rounded-md text-muted hover:bg-shell hover:text-ink"
                  onClick={() => {
                    pointAt(layer.current, note.id, false);
                    onTuck(note, true);
                  }}
                >
                  <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden>
                    <path d="M2 7h10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                  </svg>
                </button>
              </Words>
              <p className="mt-1 ml-5 flex gap-4 text-sm text-muted *:min-h-7 *:hover:text-ink *:hover:underline">
                {(size!.long.includes(key) || whole.includes(key)) && (
                  <button
                    onClick={() => setWhole(whole.includes(key) ? whole.filter((k) => k !== key) : [...whole, key])}
                  >
                    {whole.includes(key) ? "Show less" : "Show more"}
                  </button>
                )}
                <button className="on-hover" onClick={() => onEdit(item)}>
                  Edit
                </button>
                <button className="on-hover" onClick={() => onDelete(item)}>
                  Delete
                </button>
              </p>
            </article>
          );
        })}
        {looking && size && (
          <Peek
            // Beside its tab, over the text.
            at={{
              top: tops[shown.indexOf(looking)]! + tab + 6,
              ...(left ? { left: startOf(tab) } : { right: size.room - away - tab }),
            }}
            limit={size.limit}
            onClose={() => setPeek(null)}
          >
            <Words item={looking} whole>
              <button
                aria-label="Close note"
                className="-mt-2 -mr-2 grid size-10 shrink-0 place-items-center rounded-md text-muted hover:bg-shell hover:text-ink"
                onClick={() => setPeek(null)}
              >
                <svg width="13" height="13" viewBox="0 0 14 14" aria-hidden>
                  <path d="M2 2l10 10M12 2L2 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                </svg>
              </button>
            </Words>
            <p className="mt-1.5 ml-5 flex gap-5 font-semibold text-leaf *:min-h-9 *:hover:underline">
              <button
                onClick={() => {
                  setPeek(null);
                  onEdit(looking);
                }}
              >
                Edit
              </button>
              <button
                onClick={() => {
                  setPeek(null);
                  onDelete(looking);
                }}
              >
                Delete
              </button>
            </p>
          </Peek>
        )}
      </div>
    </>
  );
}

/** How far down notes on one side of two pages may go, from `top`. They stop above Spring, if he's sitting there. */
function bottomOf(around: HTMLElement, side: "left" | "right" | undefined, top: number): number {
  const end = around.clientHeight - 4;
  const him = side && around.parentElement?.querySelector(`.spring-perch[data-side-of-page="${side}"]`);
  return him ? Math.min(end, him.getBoundingClientRect().top - top - 6) : end;
}

/** A note's words, with the colour of the highlight they belong to. */
function Words({ item, whole, children }: { item: Beside; whole: boolean; children: ReactNode }) {
  const tags = tagsOf(item.note.tags, useTags(item.note.bookId));
  return (
    <div className="flex items-start gap-2">
      {item.source.quote ? (
        <span
          aria-hidden
          data-color={item.source.color ?? PLAIN}
          className="mark-dot mt-1.5 size-3 shrink-0 rounded-full border-2"
        />
      ) : (
        // It goes with the page rather than any words on it.
        <span role="img" aria-label="About this page" className="mt-1 text-muted">
          <PageIcon />
        </span>
      )}
      <p className={`min-w-0 flex-1 whitespace-pre-wrap wrap-break-word ${whole ? "" : "line-clamp-6"}`}>
        {item.note.text}
        {tags.length > 0 && (
          <span className="mt-1.5 flex flex-wrap gap-1">
            {tags.map((tag) => (
              <TagChip key={tag.id} tag={tag} />
            ))}
          </span>
        )}
      </p>
      {children}
    </div>
  );
}

/** One note over the text, or at the bottom of a phone's screen, until something else is pressed. */
function Peek({
  at,
  limit,
  onClose,
  children,
}: {
  at: { top: number; left?: number; right?: number };
  limit: number;
  onClose: () => void;
  children: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [phone] = useState(() => window.matchMedia("(pointer: coarse), (max-width: 639px)").matches);
  const space = useKeyboardSpace(phone);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    const onDown = (e: Event) => {
      const el = e.target instanceof Element ? e.target : null;
      // Its own tab closes it too.
      if (!box.current?.contains(el) && !el?.closest(".side-tab")) close.current();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close.current();
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, []);
  useLayoutEffect(() => {
    if (phone || !box.current) return;
    box.current.style.top = `${Math.max(8, Math.min(at.top, limit - box.current.offsetHeight))}px`;
  });
  if (phone) {
    return createPortal(
      <div
        ref={box}
        role="dialog"
        aria-label="Note"
        className="mark-menu fixed inset-x-0 bottom-0 z-30 max-h-[60dvh] overflow-y-auto rounded-t-[18px] border-t border-edge bg-panel px-4.5 pt-4.5 pb-5 text-[17px] text-ink shadow-[0_-10px_34px_rgb(0_0_0/0.2)]"
        style={{ bottom: space }}
      >
        {children}
      </div>,
      document.body,
    );
  }
  return (
    <div
      ref={box}
      role="dialog"
      aria-label="Note"
      className="mark-menu absolute max-h-[60dvh] w-72 overflow-y-auto rounded-xl border border-edge bg-panel p-4 shadow-xl"
      style={{ left: at.left, right: at.right }}
    >
      {children}
    </div>
  );
}

/** Makes a note's highlight stand out while the note is pointed at. */
function pointAt(layer: HTMLElement | null, id: string, on: boolean) {
  for (const mark of layer?.parentElement?.querySelectorAll(`mark[data-id="${id}"]`) ?? []) {
    mark.toggleAttribute("data-hot", on);
  }
}
