"use client";

import { useEffect, useRef, useState } from "react";
import { askFirst } from "@/lib/ask-first";
import { tagIn } from "@/lib/tag-color";
import { highlightsOf } from "@/lib/text";
import { deleteTag, recolorTag, renameTag, tagNamed, useTags } from "@/lib/note-tags";
import type { Note, NoteTag, Shade } from "@/lib/types";
import { BinIcon, CrossIcon } from "./icons";
import { TagColors, useTint } from "./Tags";

/** Every tag in a book, to rename, recolour or delete. */
export function TagManager({ bookId, notes, onClose }: { bookId: string; notes: Note[]; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const tags = useTags(bookId);
  /** The one whose colour is being changed. */
  const [coloring, setColoring] = useState<string | null>(null);
  const [name, setName] = useState("");
  useEffect(() => {
    const el = dialog.current;
    el?.showModal();
    return () => el?.close();
  }, []);

  return (
    <dialog
      ref={dialog}
      aria-labelledby="tags-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="m-auto w-[460px] max-w-[calc(100vw-1.5rem)] rounded-2xl bg-panel p-0 text-ink shadow-2xl backdrop:bg-black/50"
    >
      <div className="max-h-[calc(100dvh-3rem)] overflow-y-auto p-5 sm:p-6">
        <div className="flex items-center justify-between">
          <h2 id="tags-title" className="font-serif text-[22px] font-semibold">
            Tags
          </h2>
          <button aria-label="Close" className="btn-icon -mr-2" onClick={onClose}>
            <CrossIcon />
          </button>
        </div>
        <p className="mt-0.5 text-[15px] text-muted">For this book. Changing one changes it everywhere it’s used.</p>
        <ul className="mt-3 space-y-1">
          {tags.map((tag) => (
            <li key={tag.id}>
              <Row
                tag={tag}
                count={notes.filter((n) => n.tags?.includes(tag.id)).length}
                colored={notes.some((n) => highlightsOf(n).some((h) => tagIn(h.color) === tag.id))}
                coloring={coloring === tag.id}
                onColoring={(on) => setColoring(on ? tag.id : null)}
              />
            </li>
          ))}
        </ul>
        <form
          className="mt-3 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void tagNamed(bookId, name).then((id) => id && setName(""));
          }}
        >
          <input
            aria-label="New tag"
            placeholder="New tag"
            maxLength={30}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="min-h-10.5 min-w-0 flex-1 rounded-lg border border-edge bg-page px-3 placeholder:text-muted placeholder:opacity-100"
          />
          <button className="btn-main min-h-10.5 px-4" disabled={!name.trim()}>
            Add
          </button>
        </form>
      </div>
    </dialog>
  );
}

function Row({
  tag,
  count,
  colored,
  coloring,
  onColoring,
}: {
  tag: NoteTag;
  count: number;
  /** Whether any highlight has its color from it. */
  colored: boolean;
  coloring: boolean;
  onColoring: (on: boolean) => void;
}) {
  const tint = useTint();
  const [name, setName] = useState(tag.name);
  const [taken, setTaken] = useState(false);
  const dot = (shade: Shade) => ({ background: tint(shade).background, borderColor: tint(shade).borderColor });
  const rename = async () => {
    const ok = await renameTag(tag, name);
    setTaken(!ok);
    if (ok && !name.trim()) setName(tag.name);
  };
  return (
    <div className="reveal rounded-xl px-1.5 py-1 hover:bg-shell">
      <div className="flex items-center gap-2.5">
        <button
          aria-label={`Color of ${tag.name}`}
          title="Change its color"
          aria-expanded={coloring}
          className="size-7 shrink-0 rounded-md border-2"
          style={dot(tag.shade)}
          onClick={() => onColoring(!coloring)}
        />
        <input
          aria-label={`Name of ${tag.name}`}
          aria-invalid={taken}
          maxLength={30}
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setTaken(false);
          }}
          onBlur={() => void rename()}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
          }}
          className="min-h-10 min-w-0 flex-1 rounded-lg border border-transparent bg-transparent px-2 hover:border-edge focus:border-edge focus:bg-page"
        />
        <span className="shrink-0 text-[15px] text-muted">{count === 1 ? "1 note" : `${count} notes`}</span>
        <button
          aria-label={`Delete the tag ${tag.name}`}
          title="Delete this tag. Its notes stay"
          className="btn-icon on-hover"
          onClick={async () => {
            const ok =
              count === 0 ||
              (await askFirst({
                title: `Delete #${tag.name}?`,
                body: `It comes off ${count === 1 ? "1 note" : `${count} notes`}. The notes stay${colored ? ", and passages highlighted in its color turn green" : ""}.`,
                yes: "Delete tag",
              }));
            if (ok) void deleteTag(tag);
          }}
        >
          <BinIcon />
        </button>
      </div>
      {taken && <p className="pb-1 pl-12 text-sm text-danger">There’s a tag called that already.</p>}
      {coloring && (
        <div className="pt-2 pb-3 pl-11">
          <TagColors shade={tag.shade} onPick={(shade) => void recolorTag(tag, shade)} />
        </div>
      )}
    </div>
  );
}
