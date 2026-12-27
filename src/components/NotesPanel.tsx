"use client";

import { type FormEvent, type KeyboardEvent, useEffect, useRef, useState } from "react";
import { db } from "@/lib/db";
import type { Passage } from "@/lib/selection";
import type { Note } from "@/lib/types";

interface Props {
  open: boolean;
  notes: Note[];
  chapterTitle: (chapter: number) => string;
  /** Selected text waiting for a note. */
  passage: Passage | null;
  onDropPassage: () => void;
  /** Saves a new note. Resolves once it is stored. */
  onAdd: (text: string) => Promise<void>;
  onOpenNote: (note: Note) => void;
  onClose: () => void;
  activeId: string | null;
}

export function NotesPanel({
  open,
  notes,
  chapterTitle,
  passage,
  onDropPassage,
  onAdd,
  onOpenNote,
  onClose,
  activeId,
}: Props) {
  const [text, setText] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [removed, setRemoved] = useState<Note | null>(null);
  const [failed, setFailed] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);
  const list = useRef<HTMLUListElement>(null);

  useEffect(() => {
    if (open && passage) box.current?.focus();
  }, [open, passage]);

  useEffect(() => {
    if (open && activeId) {
      list.current?.querySelector(`[data-note="${activeId}"]`)?.scrollIntoView({ block: "nearest" });
    }
  }, [open, activeId]);

  /** Runs a change, and says so if the browser couldn't store it. */
  async function save(change: () => Promise<unknown>) {
    try {
      await change();
      setFailed(false);
      return true;
    } catch (error) {
      console.error(error);
      setFailed(true);
      return false;
    }
  }

  async function add(event?: FormEvent) {
    event?.preventDefault();
    const body = text.trim();
    if (!body && !passage) return;
    if (await save(() => onAdd(body))) setText("");
  }

  return (
    <aside
      aria-label="Notes"
      hidden={!open}
      className="fixed inset-0 z-10 flex flex-col bg-panel [[hidden]]:hidden lg:static lg:w-[380px] lg:shrink-0 lg:border-l lg:border-line"
    >
      <div className="flex items-center justify-between border-b border-line py-2 pr-2 pl-5">
        <h2 className="text-lg font-semibold">Notes</h2>
        <button className="min-h-11 rounded-lg px-3 font-semibold text-leaf hover:underline" onClick={onClose}>
          Close
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
        <form onSubmit={add}>
          {passage && (
            <div className="mb-3">
              <Quote text={passage.quote} />
              <button type="button" className="mt-1 min-h-8 text-sm text-muted hover:underline" onClick={onDropPassage}>
                Don’t attach this passage
              </button>
            </div>
          )}
          <label htmlFor="new-note" className="mb-1.5 block font-semibold">
            {passage ? "Your note on this passage" : "New note"}
          </label>
          <NoteBox id="new-note" ref={box} value={text} onChange={setText} onSubmit={() => void add()} />
          <button className="btn-main mt-2" disabled={!text.trim() && !passage}>
            Save note
          </button>
        </form>

        <div role="status">
          {failed && <p className="mt-4 rounded-lg bg-notice px-4 py-3">That didn’t save. Please try again.</p>}
          {removed && (
            <p className="mt-4 flex items-center justify-between rounded-lg bg-notice py-1 pr-1 pl-4">
              {removed.text ? "Note deleted." : "Highlight removed."}
              <button
                className="min-h-11 rounded-lg px-3 font-semibold hover:underline"
                onClick={async () => {
                  if (await save(() => db.notes.put(removed))) setRemoved(null);
                }}
              >
                Undo
              </button>
            </p>
          )}
        </div>

        {notes.length === 0 ? (
          <p className="mt-6 text-muted">
            Your notes for this book will show here. Select text on the page to highlight it or write a note about it.
          </p>
        ) : (
          <ul ref={list} className="mt-5">
            {notes.map((note) => (
              <li
                key={note.id}
                data-note={note.id}
                className={`-mx-5 border-t border-line px-5 ${note.id === activeId ? "bg-notice" : ""}`}
              >
                {editing === note.id ? (
                  <EditNote
                    note={note}
                    onCancel={() => setEditing(null)}
                    onSave={async (body) => {
                      if (await save(() => db.notes.update(note.id, { text: body }))) setEditing(null);
                    }}
                  />
                ) : (
                  <>
                    <button className="block w-full pt-3.5 text-left hover:underline" onClick={() => onOpenNote(note)}>
                      {note.quote && <Quote text={note.quote} />}
                      {note.text && (
                        <span className="mt-1.5 block whitespace-pre-wrap wrap-break-word">{note.text}</span>
                      )}
                    </button>
                    <div className="flex items-center justify-between gap-2 pb-1.5">
                      <span className="min-w-0 truncate text-sm text-muted">{chapterTitle(note.chapter)}</span>
                      <span className="flex shrink-0 text-sm">
                        <button
                          className="min-h-11 px-2 text-muted hover:text-ink hover:underline"
                          onClick={() => setEditing(note.id)}
                        >
                          {note.text ? "Edit" : "Add note"}
                        </button>
                        <button
                          className="min-h-11 pl-2 text-muted hover:text-ink hover:underline"
                          onClick={async () => {
                            if (await save(() => db.notes.delete(note.id))) setRemoved(note);
                          }}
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
        )}
      </div>
    </aside>
  );
}

function EditNote({ note, onSave, onCancel }: { note: Note; onSave: (text: string) => void; onCancel: () => void }) {
  const [text, setText] = useState(note.text);
  const box = useRef<HTMLTextAreaElement>(null);
  // A note with neither a passage nor any words would be blank.
  const empty = !note.quote && !text.trim();
  const save = () => {
    if (!empty) onSave(text.trim());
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
      {note.quote && (
        <div className="mb-2">
          <Quote text={note.quote} />
        </div>
      )}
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
  ref: React.Ref<HTMLTextAreaElement>;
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

function Quote({ text }: { text: string }) {
  return (
    <span className="line-clamp-4 font-serif">
      <span className="box-decoration-clone bg-note px-1 py-0.5 text-ink">{text}</span>
    </span>
  );
}
