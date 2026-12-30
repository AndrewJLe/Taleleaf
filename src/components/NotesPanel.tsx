"use client";

import { type FormEvent, type KeyboardEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { db } from "@/lib/db";
import { arrange, inMyOrder } from "@/lib/note-order";
import type { NoteOrder } from "@/lib/settings";
import { isFull } from "@/lib/storage";
import { shortName } from "@/lib/story";
import { highlightsOf, withHighlights } from "@/lib/text";
import { allHighlights, type Change, combine, type Keep, related, remove, together } from "@/lib/tidy";
import type { Note, Source } from "@/lib/types";
import { useReorder } from "@/lib/use-reorder";
import { updateSettings, useSettings } from "@/lib/use-settings";
import { CombineDialog } from "./CombineDialog";
import { Quote } from "./Quote";
import { SortMenu } from "./SortMenu";
import { TidyUp, type TidyUpProps } from "./TidyUp";
import { UndoBar } from "./UndoBar";

const NOTE_ORDER_NAMES: Record<NoteOrder, string> = { book: "Book order", mine: "My order" };

interface Props extends Pick<TidyUpProps, "book" | "chapters" | "marker" | "guide" | "onOpenPlace"> {
  open: boolean;
  notes: Note[];
  chapterTitle: (chapter: number) => string;
  /** Saves a new note. Resolves once it is stored. */
  onAdd: (text: string) => Promise<void>;
  /** Shows a note on its page, or another of its highlights. */
  onOpenNote: (note: Note, at?: Source) => void;
  activeId: string | null;
  /** Opens every note on a page of its own. */
  onNotebook: () => void;
}

export function NotesPanel({ open, notes, chapterTitle, onAdd, onOpenNote, activeId, onNotebook, ...tidying }: Props) {
  const [text, setText] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  /** The last change that can be undone, numbered so that a new one starts afresh. */
  const [last, setLast] = useState<{ change: Change; id: number } | null>(null);
  const changed = (change: Change) => setLast((old) => ({ change, id: (old?.id ?? 0) + 1 }));
  const forget = useCallback(() => setLast(null), []);
  const [failed, setFailed] = useState<string | null>(null);
  /** Ids of ticked notes, or null when not selecting. */
  const [ticked, setTicked] = useState<string[] | null>(null);
  const [asking, setAsking] = useState(false);
  const picked = notes.filter((n) => ticked?.includes(n.id));
  const { noteOrder } = useSettings();
  const mine = useMemo(() => (noteOrder === "mine" ? inMyOrder(notes) : notes), [noteOrder, notes]);
  const { list, shown, lifted, grip } = useReorder(
    mine.map((n) => n.id),
    (ids, moved) => {
      const arranged = ids.flatMap((id) => notes.find((n) => n.id === id) ?? []);
      updateSettings({ noteOrder: "mine" });
      void save(() => arrange(arranged, moved));
    },
  );
  // Moving a note in the book's order would replace an arrangement the reader has made already.
  const movable = notes.length > 1 && !ticked && (noteOrder === "mine" || notes.every((n) => n.rank === undefined));
  const arranged = shown.flatMap((id) => notes.find((n) => n.id === id) ?? []);
  /** The chapter a note was written in, or what it's about. A passage from the book says both. */
  const whereabouts = ({ about, chapter, quote }: Note) => {
    if (!about) return chapterTitle(chapter);
    if (about.kind === "chapter") return `About ${chapterTitle(about.chapter)}`;
    const name = about.name.replace(/^(The|An?) /, (word) => word.toLowerCase());
    return `About ${name}${quote ? `, ${shortName(chapterTitle(chapter))}` : ""}`;
  };

  useEffect(() => {
    if (open && activeId) {
      list.current?.querySelector(`[data-note="${activeId}"]`)?.scrollIntoView({ block: "nearest" });
    }
  }, [open, activeId]);

  /** Runs a change, and says so if the browser couldn't store it. */
  async function save(change: () => Promise<unknown>) {
    try {
      await change();
      setFailed(null);
      return true;
    } catch (error) {
      console.error(error);
      setFailed(
        isFull(error)
          ? "Your browser is out of storage space, so nothing was changed. Free up some disk space, then try again."
          : "That didn’t save. Please try again.",
      );
      return false;
    }
  }

  async function add(event?: FormEvent) {
    event?.preventDefault();
    const body = text.trim();
    if (!body) return;
    if (await save(() => onAdd(body))) setText("");
  }

  async function combinePicked(keep: Keep) {
    setAsking(false);
    if (await save(async () => changed(await combine(picked, together(picked), keep)))) setTicked(null);
  }

  return (
    <div>
      <button className="btn-soft mb-4 w-full" onClick={onNotebook}>
        <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden>
          <path
            d="M4 1.5h10.5v15H4zM1.8 5H6M1.8 9H6M1.8 13H6M8.5 5.5H12M8.5 8.5H12"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        Open notebook
      </button>
      <form onSubmit={add}>
        <label htmlFor="new-note" className="mb-1.5 block font-semibold">
          New note
        </label>
        <NoteBox id="new-note" value={text} onChange={setText} onSubmit={() => void add()} />
        <button className="btn-main mt-2" disabled={!text.trim()}>
          Save note
        </button>
      </form>

      <TidyUp {...tidying} notes={notes} chapterTitle={chapterTitle} save={save} onDone={changed} />

      {notes.length === 0 ? (
        <p className="mt-6 text-muted">
          Your notes for this book will show here. Select text on the page to highlight it or write a note about it.
        </p>
      ) : (
        <>
          <div className="mt-5 flex min-h-11 items-center justify-between gap-2">
            <h3 className="font-semibold">Your notes</h3>
            <span className="flex items-center gap-1.5">
              <button
                className="min-h-11 rounded-lg px-3 font-semibold text-leaf hover:underline"
                onClick={() => {
                  setTicked(ticked ? null : []);
                  setEditing(null);
                }}
              >
                {ticked ? "Cancel" : "Select"}
              </button>
              {notes.length > 1 && (
                <SortMenu
                  names={NOTE_ORDER_NAMES}
                  order={noteOrder}
                  onChange={(noteOrder) => updateSettings({ noteOrder })}
                />
              )}
            </span>
          </div>
          <ul ref={list} className="relative mt-1">
            {arranged.map((note) => (
              <li
                key={note.id}
                data-item={note.id}
                data-note={note.id}
                className={`relative -mx-5 border-t border-line pr-5 ${movable && editing !== note.id ? "pl-9.5" : "pl-5"} ${
                  note.id === activeId ? "bg-notice" : ""
                } ${note.id === lifted ? "z-1 rounded-xl bg-panel shadow-[0_16px_34px_rgb(20_25_20/0.24)] outline-1 outline-leaf select-none" : ""}`}
              >
                {movable && editing !== note.id && (
                  <button
                    {...grip(note.id)}
                    aria-label="Move this note. Use the up and down arrow keys."
                    title="Drag to move"
                    className={`absolute top-2 left-1 grid h-11 w-8 touch-none place-items-center rounded-lg hover:bg-shell hover:text-ink ${
                      note.id === lifted ? "cursor-grabbing text-leaf" : "cursor-grab text-muted"
                    }`}
                  >
                    <svg width="11" height="17" viewBox="0 0 12 18" fill="currentColor" aria-hidden>
                      {[3, 9, 15].flatMap((y) => [3, 9].map((x) => <circle key={`${x}-${y}`} cx={x} cy={y} r="1.6" />))}
                    </svg>
                  </button>
                )}
                {ticked ? (
                  <label className="flex cursor-pointer items-start gap-3 py-3.5">
                    <input
                      type="checkbox"
                      className="mt-1 size-5 shrink-0 accent-leaf"
                      checked={ticked.includes(note.id)}
                      onChange={(e) =>
                        setTicked(e.target.checked ? [...ticked, note.id] : ticked.filter((id) => id !== note.id))
                      }
                    />
                    <span className="min-w-0 flex-1">
                      {highlightsOf(note).map((h) => (
                        <span key={`${h.chapter}:${h.start}:${h.end}`} className="mb-1.5 block">
                          <Quote text={h.quote} color={h.color} />
                        </span>
                      ))}
                      {note.text && <span className="block whitespace-pre-wrap wrap-break-word">{note.text}</span>}
                      <span className="mt-1 block truncate text-sm text-muted">{whereabouts(note)}</span>
                    </span>
                  </label>
                ) : editing === note.id ? (
                  <EditNote
                    note={note}
                    onCancel={() => setEditing(null)}
                    onSave={async (body, highlights) => {
                      if (!(await save(() => db.notes.put(rewrite(note, body, highlights))))) return;
                      setEditing(null);
                      // Undoing an older change now could overwrite this edit.
                      forget();
                    }}
                  />
                ) : (
                  <>
                    <div className="pt-3.5">
                      {highlightsOf(note).map((h, i) => (
                        <button
                          key={`${h.chapter}:${h.start}:${h.end}`}
                          className="mb-1.5 block w-full text-left hover:underline"
                          onClick={() => onOpenNote(note, h)}
                        >
                          <Quote text={h.quote} color={h.color} />
                          {/* The first one's chapter is at the foot of the note. */}
                          {i > 0 && h.chapter !== note.chapter && (
                            <span className="block truncate text-sm text-muted">{chapterTitle(h.chapter)}</span>
                          )}
                        </button>
                      ))}
                      {note.text && (
                        <button
                          className="block w-full text-left whitespace-pre-wrap wrap-break-word hover:underline"
                          onClick={() => onOpenNote(note)}
                        >
                          {note.text}
                        </button>
                      )}
                    </div>
                    {related(note, notes).map((other) => (
                      <button
                        key={other.id}
                        className="mt-1 block min-h-8 w-full truncate text-left text-sm text-muted hover:text-ink hover:underline"
                        onClick={() => onOpenNote(other)}
                      >
                        Linked: {other.text || `“${other.quote}”`}
                      </button>
                    ))}
                    <div className="flex items-center justify-between gap-2 pb-1.5">
                      <span className="min-w-0 truncate text-sm text-muted">{whereabouts(note)}</span>
                      <span className="flex shrink-0 text-sm">
                        <button
                          className="min-h-11 px-2 text-muted hover:text-ink hover:underline"
                          onClick={() => setEditing(note.id)}
                        >
                          {note.text ? "Edit" : "Add note"}
                        </button>
                        <button
                          className="min-h-11 pl-2 text-muted hover:text-ink hover:underline"
                          onClick={() => void save(async () => changed(await remove([note])))}
                        >
                          Delete
                        </button>
                      </span>
                    </div>
                  </>
                )}
              </li>
            ))}
          </ul>
        </>
      )}

      {/* Kept in view, since the note or suggestion that changed can be anywhere in the list. */}
      <div role="status" className="sticky bottom-0 z-1 mt-4">
        {failed && <p className="mb-2 rounded-lg border border-edge bg-notice px-4 py-3 shadow-lg">{failed}</p>}
        {ticked ? (
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-edge bg-panel px-4 py-2.5 shadow-lg">
            <span className="min-w-0 flex-1">
              {picked.length === 0 ? "None selected" : `${picked.length} selected`}
            </span>
            <button className="btn-main px-4" disabled={picked.length < 2} onClick={() => setAsking(true)}>
              Combine
            </button>
            <button
              className="btn-plain px-4"
              disabled={picked.length === 0}
              onClick={async () => {
                if (await save(async () => changed(await remove(picked)))) setTicked(null);
              }}
            >
              Delete
            </button>
          </div>
        ) : (
          last && <UndoBar key={last.id} change={last.change} visible={open} save={save} onGone={forget} />
        )}
      </div>

      {asking && (
        <CombineDialog
          count={picked.length}
          passages={allHighlights(picked)}
          onCombine={(keep) => void combinePicked(keep)}
          onCancel={() => setAsking(false)}
        />
      )}
    </div>
  );
}

/** A note with new words, and only some of its highlights. */
function rewrite(note: Note, text: string, highlights: Source[]): Note {
  return { ...(highlights.length > 0 ? withHighlights(note, highlights) : note), text };
}

function EditNote({
  note,
  onSave,
  onCancel,
}: {
  note: Note;
  onSave: (text: string, highlights: Source[]) => void;
  onCancel: () => void;
}) {
  const [text, setText] = useState(note.text);
  const [highlights, setHighlights] = useState(() => highlightsOf(note));
  const box = useRef<HTMLTextAreaElement>(null);
  // A note with neither a passage nor any words would be blank.
  const empty = !note.quote && !text.trim();
  const save = () => {
    if (!empty) onSave(text.trim(), highlights);
  };

  useEffect(() => box.current?.focus(), []);

  return (
    <form
      className="py-3.5"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      {highlights.map((h) => (
        <div key={`${h.chapter}:${h.start}:${h.end}`} className="mb-2">
          <Quote text={h.quote} color={h.color} />
          {highlights.length > 1 && (
            <button
              type="button"
              className="min-h-8 text-sm text-muted hover:text-ink hover:underline"
              onClick={() => setHighlights(highlights.filter((other) => other !== h))}
            >
              Remove this highlight
            </button>
          )}
        </div>
      ))}
      <NoteBox label="Edit note" ref={box} value={text} onChange={setText} onSubmit={save} />
      <div className="mt-2 flex gap-2">
        <button className="btn-main" disabled={empty}>
          Save
        </button>
        <button type="button" className="btn-plain" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

function NoteBox({
  id,
  label,
  ref,
  value,
  onChange,
  onSubmit,
}: {
  id?: string;
  label?: string;
  ref?: React.Ref<HTMLTextAreaElement>;
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
}) {
  return (
    <textarea
      id={id}
      aria-label={label}
      ref={ref}
      rows={3}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={(e: KeyboardEvent) => {
        if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
          e.preventDefault();
          onSubmit();
        }
      }}
      className="block w-full resize-y rounded-lg border border-edge bg-page px-3 py-2.5"
    />
  );
}
