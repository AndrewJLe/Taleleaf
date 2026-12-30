"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useId, useRef, useState } from "react";
import { authorOf, coverColor, COVERS, titleOf } from "@/lib/books";
import { db } from "@/lib/db";
import { brightness, contrast, css } from "@/lib/shade";
import type { Book, Look } from "@/lib/types";
import { ColorWheel } from "../ColorWheel";
import { Cover } from "../Cover";

/** Where a book's title, author and cover are changed. Only how it looks here changes, never the book's own file. */
export function CoverEditor({ book, onClose }: { book: Book; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useId();
  const picture = useLiveQuery(async () => (await db.covers.where("bookId").equals(book.id).count()) > 0, [book.id]);
  const [look, setLook] = useState<Look>(book.look ?? {});
  const change = (next: Look) => setLook({ ...look, ...next });
  const shown = { ...book, look };
  const plain = look.plain || picture === false;
  useEffect(() => {
    const el = dialog.current;
    el?.showModal();
    return () => el?.close();
  }, []);

  async function save() {
    const title = look.title?.trim();
    const author = look.author?.trim();
    const next: Look = {
      ...(title && title !== book.title && { title }),
      ...(author && author !== book.author && { author }),
      ...(look.color && { color: look.color }),
      ...(look.plain && { plain: true as const }),
    };
    await db.books.update(book.id, { look: Object.keys(next).length > 0 ? next : undefined });
    onClose();
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby={heading}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="m-auto w-[700px] max-w-[calc(100vw-1.5rem)] rounded-2xl bg-panel p-0 text-ink shadow-2xl backdrop:bg-black/50"
    >
      <form
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto p-5 sm:p-7"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <h2 id={heading} className="text-xl font-semibold">
          Customize cover
        </h2>
        <div className="mt-5 grid gap-6 sm:grid-cols-[200px_minmax(0,1fr)] sm:gap-8">
          <Cover
            book={shown}
            className="aspect-[2/3] w-full self-start rounded-md shadow-[0_18px_30px_-16px_rgb(0_0_0/0.45)] max-sm:mx-auto max-sm:max-w-36"
          />
          <div>
            <Field
              label="Title"
              value={look.title ?? titleOf(book)}
              original={book.title}
              onChange={(title) => change({ title })}
            />
            <Field
              label="Author"
              value={look.author ?? authorOf(book)}
              original={book.author}
              onChange={(author) => change({ author })}
            />
            {picture && (
              <label className="mt-4 flex min-h-11 cursor-pointer items-center gap-2.5">
                <input
                  type="checkbox"
                  className="size-5 accent-leaf"
                  checked={!look.plain}
                  onChange={(e) => change({ plain: e.target.checked ? undefined : true })}
                />
                Use the picture from the book
              </label>
            )}
            {plain && (
              <fieldset className="mt-4">
                <legend className="mb-2 font-semibold">Color</legend>
                <div className="mb-4 flex flex-wrap gap-2">
                  {COVERS.map((color) => (
                    <button
                      key={color.join()}
                      type="button"
                      aria-label={`Cover color, hue ${color[0]}`}
                      aria-pressed={coverColor(shown).join() === color.join()}
                      className="size-10 rounded-full outline-offset-3 aria-pressed:outline-3 aria-pressed:outline-leaf"
                      style={{ background: css(color) }}
                      onClick={() => change({ color })}
                    />
                  ))}
                </div>
                <ColorWheel
                  shade={coverColor(shown)}
                  // White words have to stay readable on it.
                  onPick={([h, s, l]) => change({ color: [h, s, Math.min(l, deepest(h, s))] })}
                />
              </fieldset>
            )}
          </div>
        </div>
        <div className="mt-7 flex flex-wrap items-center gap-2.5">
          <button className="btn-main px-6">Save</button>
          <button type="button" className="btn-plain" onClick={onClose}>
            Cancel
          </button>
          {Object.values(look).some(Boolean) && (
            <button type="button" className="btn-text mx-1 min-h-11 sm:ml-auto" onClick={() => setLook({})}>
              Put back the original
            </button>
          )}
        </div>
      </form>
    </dialog>
  );
}

/** The lightest a colour can be with white words still easy to read on it. */
function deepest(h: number, s: number): number {
  let l = 60;
  while (l > 10 && contrast(brightness([h, s, l]), 1) < 4.5) l--;
  return l;
}

function Field({
  label,
  value,
  original,
  onChange,
}: {
  label: string;
  value: string;
  original: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="mt-3 block first:mt-0">
      <span className="font-semibold">{label}</span>
      <input
        value={value}
        placeholder={original}
        maxLength={200}
        onChange={(e) => onChange(e.target.value)}
        className="mt-1 block min-h-11 w-full rounded-lg border border-edge bg-page px-3 placeholder:text-muted placeholder:opacity-100"
      />
    </label>
  );
}
