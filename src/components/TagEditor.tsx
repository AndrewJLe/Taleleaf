"use client";

import { useEffect, useId, useRef, useState } from "react";
import { saveTag, type Tagged, useTags } from "@/lib/tags";

const OPEN = "taleleaf:tags";

/** Opens the editor over whatever is showing. What opened it can go away meanwhile, such as a menu for selected words. */
export const openTagEditor = () => window.dispatchEvent(new Event(OPEN));

export function TagEditorHost() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const show = () => setOpen(true);
    window.addEventListener(OPEN, show);
    return () => window.removeEventListener(OPEN, show);
  }, []);
  return open ? <TagEditor onClose={() => setOpen(false)} /> : null;
}

/** Where highlight colours are named, added and taken away. */
function TagEditor({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const { all, offered } = useTags();
  const spare = all.filter((t) => !t.on);
  useEffect(() => {
    const el = dialog.current;
    el?.showModal();
    return () => el?.close();
  }, []);

  return (
    <dialog
      ref={dialog}
      aria-labelledby={title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="m-auto w-[440px] max-w-[calc(100vw-2rem)] rounded-2xl bg-panel p-0 text-ink shadow-2xl backdrop:bg-black/50"
    >
      <div className="max-h-[calc(100dvh-4rem)] overflow-y-auto p-6">
        <h2 id={title} className="text-xl font-semibold">
          Highlight tags
        </h2>
        <p className="mt-1.5 text-muted">Name each color for what you use it for, such as clues or favorite lines.</p>
        <ul className="mt-4 space-y-2">
          {offered.map((tag) => (
            <Row key={tag.id} tag={tag} last={offered.length === 1} />
          ))}
        </ul>
        {spare.length > 0 && (
          <>
            <h3 className="mt-6 font-semibold">Add a color</h3>
            <div className="mt-1 -ml-1.5 flex flex-wrap">
              {spare.map((tag) => (
                <button
                  key={tag.id}
                  title={tag.label}
                  aria-label={`Add ${tag.label}`}
                  className="group grid size-12 place-items-center"
                  onClick={() => void saveTag({ ...tag, on: true })}
                >
                  <span
                    data-color={tag.id}
                    className="mark-dot size-8 rounded-full border-2 transition-transform group-hover:scale-112 motion-reduce:transition-none"
                  />
                </button>
              ))}
            </div>
          </>
        )}
        <button className="btn-main mt-5" onClick={onClose}>
          Done
        </button>
      </div>
    </dialog>
  );
}

function Row({ tag, last }: { tag: Tagged; last: boolean }) {
  return (
    <li className="flex items-center gap-3">
      <span data-color={tag.id} className="mark-dot size-7 shrink-0 rounded-full border-2" aria-hidden />
      <input
        // A name that arrives from another device replaces what's here.
        key={tag.name}
        aria-label={`Name for ${tag.id}`}
        placeholder={tag.id[0]!.toUpperCase() + tag.id.slice(1)}
        defaultValue={tag.name}
        maxLength={40}
        className="min-h-11 min-w-0 flex-1 rounded-lg border border-edge bg-page px-3 placeholder:text-muted placeholder:opacity-100"
        onBlur={(e) => {
          if (e.target.value.trim() !== tag.name) void saveTag({ ...tag, name: e.target.value });
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
      />
      <button
        disabled={last}
        title="Highlights you’ve made keep their color"
        className="min-h-11 rounded-lg px-2 text-muted hover:text-ink hover:underline disabled:opacity-40"
        onClick={() => void saveTag({ ...tag, on: false })}
      >
        Remove
      </button>
    </li>
  );
}
