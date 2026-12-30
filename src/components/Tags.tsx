"use client";

import { useId, useRef, useState } from "react";
import { hueName } from "@/lib/color-names";
import { freshShade, TAG_COLORS, tagNamed, tagNote, tagsOf, untagNote, useTags } from "@/lib/note-tags";
import { css, paint } from "@/lib/shade";
import type { Note, NoteTag, Shade } from "@/lib/types";
import { useMode } from "@/lib/use-settings";
import { ColorWheel } from "./ColorWheel";
import { CrossIcon, PlusIcon } from "./icons";
import { useSome } from "./More";

/** How a tag's colour looks in the reading mode that's on. */
export function useTint() {
  const night = useMode() === "dark";
  return (shade: Shade) => {
    const { mark, line, ink } = paint(shade, night);
    return { background: css(mark), color: ink, borderColor: css(line) };
  };
}

/** What a tag looks like everywhere: a flat label with a #, so that it's never taken for a highlight colour. */
export function TagLabel({ name, shade, className = "" }: { name: string; shade: Shade; className?: string }) {
  const { background, color } = useTint()(shade);
  return (
    <span
      className={`inline-flex h-6.5 max-w-full min-w-0 items-center rounded-md px-2 font-sans text-sm font-semibold ${className}`}
      style={{ background, color }}
    >
      <span className="truncate">#{name}</span>
    </span>
  );
}

/** One tag. Its button to take it off shows on its corner when it's pointed at, or always on a touch screen. */
export function TagChip({ tag, onDrop }: { tag: NoteTag; onDrop?: () => void }) {
  const { color } = useTint()(tag.shade);
  return (
    <span className="group/tag relative inline-flex max-w-full">
      <TagLabel
        name={tag.name}
        shade={tag.shade}
        className={onDrop ? "pointer-coarse:h-8 pointer-coarse:pr-8" : undefined}
      />
      {onDrop && (
        <button
          type="button"
          aria-label={`Remove the tag ${tag.name}`}
          title="Remove this tag"
          className="absolute -top-1.5 -right-1.5 grid size-4.5 place-items-center rounded-full border border-edge bg-panel text-ink opacity-0 shadow-sm transition-opacity group-hover/tag:opacity-100 before:absolute before:-inset-1 hover:border-danger hover:text-danger focus-visible:opacity-100 pointer-coarse:inset-y-0 pointer-coarse:top-0 pointer-coarse:right-0 pointer-coarse:size-8 pointer-coarse:border-0 pointer-coarse:bg-transparent pointer-coarse:text-(--on-tag) pointer-coarse:opacity-100 pointer-coarse:shadow-none"
          style={{ "--on-tag": color } as React.CSSProperties}
          onClick={(e) => {
            e.stopPropagation();
            onDrop();
          }}
        >
          <CrossIcon size={9} />
        </button>
      )}
    </span>
  );
}

/** How many tags show on a note, and to choose from, before the rest are asked for. */
const ON_A_NOTE = 6;
const TO_CHOOSE = 24;

interface RowProps {
  bookId: string;
  ids?: string[];
  onAdd?: (id: string) => void;
  onDrop?: (id: string) => void;
  /** Hides the button to add more until what they're on is pointed at. */
  quiet?: boolean;
  className?: string;
}

/** The tags on something, and a button after the last to add more. */
export function TagRow({ bookId, ids, onAdd, onDrop, quiet, className = "" }: RowProps) {
  const all = useTags(bookId);
  const mine = tagsOf(ids, all);
  const { shown, more } = useSome(mine, ON_A_NOTE);
  if (mine.length === 0 && !onAdd) return null;
  return (
    <div className={`flex flex-wrap items-center gap-1.5 ${className}`}>
      {shown.map((tag) => (
        <TagChip key={tag.id} tag={tag} onDrop={onDrop && (() => onDrop(tag.id))} />
      ))}
      {more}
      {onAdd && <TagPicker bookId={bookId} has={ids} onPick={onAdd} quiet={quiet} />}
    </div>
  );
}

/** A saved note's tags, which change as soon as they're clicked. */
export function NoteTags({ note, className }: { note: Note; className?: string }) {
  return (
    <TagRow
      bookId={note.bookId}
      ids={note.tags}
      onAdd={(id) => void tagNote(note, id)}
      onDrop={(id) => void untagNote(note, id)}
      quiet
      className={className}
    />
  );
}

/** A small button that opens the book's other tags. */
export function TagPicker({
  bookId,
  has,
  onPick,
  quiet,
}: {
  bookId: string;
  /** Ids of the tags it has already. */
  has?: string[];
  onPick: (id: string) => void;
  quiet?: boolean;
}) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        ref={button}
        type="button"
        popoverTarget={id}
        aria-label="Add a tag"
        aria-expanded={open}
        title="Add a tag"
        className={`grid size-6.5 shrink-0 place-items-center rounded-md text-muted hover:bg-tint hover:text-leaf aria-expanded:bg-tint aria-expanded:text-leaf pointer-coarse:size-9 ${quiet ? "on-hover" : ""}`}
      >
        <span className="grid scale-80 place-items-center" aria-hidden>
          <PlusIcon />
        </span>
      </button>
      <div
        ref={menu}
        id={id}
        popover="auto"
        role="dialog"
        aria-label="Add a tag"
        onBeforeToggle={(e) => {
          if (e.newState !== "open") return;
          const { top, bottom, left } = button.current!.getBoundingClientRect();
          const el = menu.current!;
          el.style.left = `${Math.max(8, Math.min(left, window.innerWidth - 336))}px`;
          const up = window.innerHeight - bottom < 320 && top > window.innerHeight - bottom;
          el.style.top = up ? "auto" : `${bottom + 6}px`;
          el.style.bottom = up ? `${window.innerHeight - top + 6}px` : "auto";
        }}
        onToggle={(e) => setOpen(e.newState === "open")}
        className="fixed inset-auto m-0 max-h-[70dvh] w-80 max-w-[calc(100vw-1rem)] overflow-y-auto rounded-xl border border-line bg-panel p-2 font-sans text-base text-ink shadow-xl select-none"
      >
        {open && (
          <TagChooser
            bookId={bookId}
            has={has}
            onPick={(tag) => {
              onPick(tag);
              menu.current?.hidePopover();
              button.current?.focus({ preventScroll: true });
            }}
          />
        )}
      </div>
    </>
  );
}

/** The book's other tags to choose from, and a way to make a new one, in a colour of its own, by typing its name. */
export function TagChooser({
  bookId,
  has,
  counts,
  onPick,
}: {
  bookId: string;
  has?: string[];
  /** How many notes have each. */
  counts?: (id: string) => number;
  onPick: (id: string) => void;
}) {
  const all = useTags(bookId);
  const [query, setQuery] = useState("");
  /** The colour for a new one, once the reader has chosen it. */
  const [chosen, setChosen] = useState<Shade | null>(null);
  const left = all.filter((t) => !has?.includes(t.id));
  const wanted = query.replace(/^[\s#]+/, "").trim();
  const low = wanted.toLowerCase();
  const shown = left.filter((t) => t.name.toLowerCase().includes(low));
  const some = useSome(shown, TO_CHOOSE, "tags");
  const exact = shown.find((t) => t.name.toLowerCase() === low);
  const isNew = wanted !== "" && !all.some((t) => t.name.toLowerCase() === low);
  const shade = chosen ?? freshShade(all);

  const pick = (tag: string) => {
    setQuery("");
    setChosen(null);
    onPick(tag);
  };
  const make = async () => {
    const tag = await tagNamed(bookId, wanted, shade);
    if (tag) pick(tag);
  };

  return (
    <>
      <input
        ref={focusUnlessTouch}
        aria-label="Find or make a tag"
        placeholder={left.length > 0 ? "Find or make a tag" : "Name a new tag"}
        value={query}
        maxLength={30}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== "Enter") return;
          // It can be inside a form, which that would send.
          e.preventDefault();
          if (exact) pick(exact.id);
          else if (isNew) void make();
        }}
        className="block min-h-10.5 w-full rounded-lg border border-edge bg-page px-3 placeholder:text-muted placeholder:opacity-100"
      />
      {shown.length > 0 && (
        // All of them at once, so that nobody has to remember what they called one.
        <ul className="mt-2 flex max-h-[min(19rem,42dvh)] flex-wrap gap-1.5 overflow-y-auto p-0.5 [scrollbar-width:thin]">
          {some.shown.map((tag) => (
            <li key={tag.id} className="max-w-full">
              <button
                type="button"
                title={counts && `On ${counts(tag.id) === 1 ? "1 note" : `${counts(tag.id)} notes`}`}
                className="flex max-w-full rounded-md outline-offset-1 hover:outline-2 hover:outline-leaf"
                onClick={() => pick(tag.id)}
              >
                <TagLabel name={tag.name} shade={tag.shade} className="pointer-coarse:h-9" />
              </button>
            </li>
          ))}
          {some.more && <li>{some.more}</li>}
        </ul>
      )}
      {isNew && (
        <div className={shown.length > 0 ? "mt-1 border-t border-line pt-1" : ""}>
          <p className="mt-2 flex items-center gap-2 px-1.5 text-[15px] text-muted">
            <span className="shrink-0">New tag</span>
            <TagLabel name={wanted} shade={shade} />
          </p>
          <div className="px-1.5">
            <TagColors shade={shade} onPick={setChosen} />
          </div>
          <button type="button" className="btn-main mt-3 min-h-10 px-4" onClick={() => void make()}>
            Make tag
          </button>
        </div>
      )}
      {wanted && shown.length === 0 && !isNew && (
        <p className="px-1.5 pt-2 pb-1 text-[15px] text-muted">It has that tag already.</p>
      )}
    </>
  );
}

/** The colours a tag can have, and a wheel for any other. */
export function TagColors({ shade, onPick }: { shade: Shade; onPick: (shade: Shade) => void }) {
  const [wheel, setWheel] = useState(false);
  const tint = useTint();
  const other = !TAG_COLORS.some((c) => c.join() === shade.join());
  const square = (on: boolean) =>
    `size-6.5 rounded-md outline-offset-2 pointer-coarse:size-8 ${on ? "outline-2 outline-leaf" : ""}`;
  return (
    <>
      <div role="group" aria-label="Tag color" className="mt-2.5 flex flex-wrap gap-1.75">
        {TAG_COLORS.map((c) => {
          const on = c.join() === shade.join();
          const { background, borderColor } = tint(c);
          return (
            <button
              key={c.join()}
              type="button"
              aria-label={hueName(c)}
              title={hueName(c)}
              aria-pressed={on}
              className={`border-2 ${square(on)}`}
              style={{ background, borderColor }}
              onClick={() => onPick(c)}
            />
          );
        })}
        <button
          type="button"
          aria-label="Any color"
          title="Any color"
          aria-expanded={wheel}
          className={`color-wheel ${square(other)}`}
          onClick={() => setWheel(!wheel)}
        />
      </div>
      {wheel && (
        <div className="mt-3 w-48 max-w-full">
          <ColorWheel shade={shade} onPick={onPick} />
        </div>
      )}
    </>
  );
}

/** On a phone the keyboard would cover the tags. */
const focusUnlessTouch = (el: HTMLInputElement | null) => {
  if (el && !window.matchMedia("(pointer: coarse)").matches) el.focus({ preventScroll: true });
};
