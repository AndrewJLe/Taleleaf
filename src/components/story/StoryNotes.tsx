"use client";

import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import { addNote, db } from "@/lib/db";
import { isFull } from "@/lib/storage";
import { highlightsOf } from "@/lib/text";
import { type Change, remove } from "@/lib/tidy";
import type { Note, Place, Subject } from "@/lib/types";
import { Section } from "./parts";

/** Half-written notes, so that looking at something else doesn't lose one. */
const drafts = new Map<string, string>();

interface Props {
  bookId: string;
  about: Subject;
  /** What the note is about, for the hint in an empty box. */
  name: string;
  notes: Note[];
  /** The page being read, which a new note is dated with. */
  place: Place;
  /** A chapter's number, or its name if it has none. */
  chapterLabel: (chapter: number) => string;
  onOpenNote: (note: Note) => void;
}

/** The reader's own notes about someone or something. */
export function StoryNotes({ bookId, about, name, notes, place, chapterLabel, onOpenNote }: Props) {
  const key = `${bookId}:${JSON.stringify(about)}`;
  /** "new", or the id of the note being changed. */
  const [editing, setEditing] = useState<string | null>(() => (drafts.get(key) ? "new" : null));
  const [deleted, setDeleted] = useState<Change | null>(null);
  const [fresh, setFresh] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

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

  async function add(text: string) {
    const here = { chapter: place.chapter, start: place.offset, end: place.offset, quote: "" };
    const saved = await save(async () => setFresh((await addNote({ bookId, ...here, text, about })).id));
    if (!saved) return;
    drafts.delete(key);
    setEditing(null);
    setDeleted(null);
  }

  return (
    <Section
      title="Your notes"
      count={notes.length}
      aside={
        editing === null && (
          <button className="btn-soft" onClick={() => setEditing("new")}>
            Add a note
          </button>
        )
      }
    >
      <div className="space-y-2">
        {editing === "new" && (
          <NoteForm
            label={`Write a note about ${name}`}
            start={drafts.get(key) ?? ""}
            action="Save note"
            onChange={(text) => (text ? drafts.set(key, text) : drafts.delete(key))}
            onSave={(text) => void add(text)}
            onCancel={() => {
              drafts.delete(key);
              setEditing(null);
            }}
          />
        )}
        {notes.map((note) =>
          editing === note.id ? (
            <NoteForm
              key={note.id}
              label="Edit note"
              start={note.text}
              action="Save"
              // A highlight can do without words.
              blank={note.quote !== ""}
              onSave={async (text) => {
                if (await save(() => db.notes.update(note.id, { text }))) setEditing(null);
              }}
              onCancel={() => setEditing(null)}
            />
          ) : (
            <div key={note.id} className={`rounded-xl bg-tint px-4 pt-3 pb-2 ${note.id === fresh ? "story-note" : ""}`}>
              {highlightsOf(note).map((h) => (
                <button
                  key={`${h.chapter}:${h.start}:${h.end}`}
                  className="mb-1.5 block w-full border-l-3 border-leaf pl-3 text-left font-serif hover:underline"
                  onClick={() => onOpenNote({ ...note, ...h })}
                >
                  <span className="line-clamp-4">{h.quote}</span>
                </button>
              ))}
              {note.text && <p className="whitespace-pre-wrap wrap-break-word">{note.text}</p>}
              <div className="mt-1 flex items-center gap-5 text-[15px]">
                <span className="min-w-0 flex-1 truncate text-muted">
                  {note.quote ? "From" : "Written in"} {chapterLabel(note.chapter)}
                </span>
                <button className="btn-text" onClick={() => setEditing(note.id)}>
                  Edit
                </button>
                <button className="btn-text" onClick={() => void save(async () => setDeleted(await remove([note])))}>
                  Delete
                </button>
              </div>
            </div>
          ),
        )}
      </div>
      <div role="status">
        {failed && <p className="mt-2 rounded-lg bg-notice px-4 py-3">{failed}</p>}
        {deleted && (
          <p className="mt-2">
            Note deleted.{" "}
            <button
              className="btn-text mx-0"
              onClick={async () => {
                if (await save(() => db.notes.bulkPut(deleted.before))) setDeleted(null);
              }}
            >
              Undo
            </button>
          </p>
        )}
      </div>
    </Section>
  );
}

function NoteForm({
  label,
  start,
  action,
  blank = false,
  onChange,
  onSave,
  onCancel,
}: {
  label: string;
  start: string;
  action: string;
  blank?: boolean;
  onChange?: (text: string) => void;
  onSave: (text: string) => void;
  onCancel: () => void;
}) {
  const [text, setText] = useState(start);
  const box = useRef<HTMLTextAreaElement>(null);
  const ready = blank || text.trim() !== "";
  useEffect(() => box.current?.focus(), []);
  return (
    <form
      className="rounded-xl bg-tint p-3.5"
      onSubmit={(e) => {
        e.preventDefault();
        if (ready) onSave(text.trim());
      }}
    >
      <textarea
        ref={box}
        aria-label={label}
        placeholder={label}
        rows={3}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          onChange?.(e.target.value);
        }}
        onKeyDown={(e: KeyboardEvent<HTMLTextAreaElement>) => {
          if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) e.currentTarget.form?.requestSubmit();
        }}
        className="block w-full resize-y rounded-lg border border-edge bg-panel px-3.5 py-2.5 placeholder:text-muted placeholder:opacity-100"
      />
      <div className="mt-2.5 flex gap-2">
        <button className="btn-main" disabled={!ready}>
          {action}
        </button>
        <button type="button" className="btn-soft" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}
