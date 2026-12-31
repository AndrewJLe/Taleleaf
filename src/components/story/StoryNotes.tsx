"use client";

import { Fragment, useMemo, useState } from "react";
import { addNote, db } from "@/lib/db";
import { draftOf, useDrafts } from "@/lib/drafts";
import { mayDelete } from "@/lib/ask-first";
import { linkChange, linkOf, linksOf, newLink, unlinked } from "@/lib/note-link";
import { updateSettings, useSettings } from "@/lib/use-settings";
import { NoteForm, type Written } from "../NoteForm";
import { LongText, useSome } from "../More";
import { NoteTags } from "../Tags";
import { tagging } from "@/lib/tag-color";
import { arrange, inMyOrder, pin, pinnedFirst } from "@/lib/note-order";
import { isFull } from "@/lib/storage";
import { highlightsOf } from "@/lib/text";
import { type Change, remove } from "@/lib/tidy";
import type { Note, Place, Subject } from "@/lib/types";
import { useReorder } from "@/lib/use-reorder";
import { GripIcon } from "../icons";
import { PinButton } from "../PinButton";
import { Quote } from "../Quote";
import { Section } from "./parts";

const NOTES_SHOWN = 8;

interface Props {
  bookId: string;
  about: Subject;
  /** What the note is about, for the hint in an empty box. */
  name: string;
  notes: Note[];
  /** The page being read, which a new note is dated with. */
  place: Place;
  /** What to call that page. */
  hereLabel: string;
  /** A chapter's number, or its name if it has none. */
  chapterLabel: (chapter: number) => string;
  onOpenNote: (note: Note) => void;
}

/** The reader's own notes about someone or something. */
export function StoryNotes({ bookId, about, name, notes, place, hereLabel, chapterLabel, onOpenNote }: Props) {
  const key = draftOf.about(bookId, about);
  const drafts = useDrafts();
  const { linkNotes, linkChapters } = useSettings();
  /** "new", or the id of the note being changed. */
  const [editing, setEditing] = useState<string | null>(null);
  // One that was left half-written is still open.
  const writing = editing === "new" || (editing === null && key in drafts);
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

  const arranged = useMemo(() => pinnedFirst(inMyOrder(notes, "storyRank")), [notes]);
  const pinned = notes.filter((n) => n.pinned).length;
  const isPinned = (id: string) => !!notes.find((n) => n.id === id)?.pinned;
  const { list, shown, lifted, grip } = useReorder(
    arranged.map((n) => n.id),
    (ids, moved) => {
      const next = ids.flatMap((id) => notes.find((n) => n.id === id) ?? []);
      void save(() => arrange(next, moved, "storyRank"));
    },
    (ids) => [...ids.filter(isPinned), ...ids.filter((id) => !isPinned(id))],
  );
  const some = useSome(shown, NOTES_SHOWN, "notes");
  // With some hidden there'd be no telling where one was put.
  const movable = notes.length > 1 && !some.cut;

  async function add({ text, tags, links }: Written) {
    const here = { chapter: place.chapter, start: place.offset, end: place.offset, quote: "" };
    const extras = { ...(tags.length > 0 && { tags }), ...linksOf(links) };
    return save(async () => {
      setFresh((await addNote({ bookId, ...here, text, about, ...extras })).id);
      setDeleted(null);
    });
  }

  return (
    <Section
      title="Your notes"
      count={notes.length}
      aside={
        editing === null &&
        !writing && (
          <button className="btn-soft" onClick={() => setEditing("new")}>
            Add a note
          </button>
        )
      }
    >
      <div className="space-y-2">
        {writing && (
          <div data-spring-box className="rounded-xl bg-tint p-3.5">
            <NoteForm
              bookId={bookId}
              draft={key}
              label={`Write a note about ${name}`}
              link={
                // Written on a chapter's page, it's that chapter's already.
                about.kind === "chapter"
                  ? { page: linkNotes, chapter: false, where: "current page" }
                  : newLink({ page: linkNotes, chapter: linkChapters }, place.chapter, chapterLabel)
              }
              onLink={({ page, chapter }) =>
                updateSettings({ linkNotes: page, ...(about.kind !== "chapter" && { linkChapters: chapter }) })
              }
              onSave={add}
              onClose={() => setEditing(null)}
            />
          </div>
        )}
      </div>
      <ul ref={list} className="relative">
        {some.shown.map((id, i) => {
          const note = notes.find((n) => n.id === id);
          if (!note) return null;
          const last = notes.find((n) => n.id === shown[i - 1]);
          const heads = pinned > 0 && !!last?.pinned !== !!note.pinned;
          return (
            <Fragment key={id}>
              {pinned > 0 && (i === 0 || heads) && (
                <li className="pt-3 pb-1.5 text-[15px] font-semibold text-muted">
                  {note.pinned ? "Pinned" : "Other notes"}
                </li>
              )}
              <li data-item={id} className={`relative pb-2 ${id === lifted ? "z-1" : ""}`}>
                {editing === id ? (
                  <div data-spring-box className="rounded-xl bg-tint p-3.5">
                    <NoteForm
                      bookId={bookId}
                      draft={draftOf.note(bookId, id)}
                      label="Your note"
                      start={note}
                      // A highlight can do without words.
                      blank={note.quote !== ""}
                      link={linkOf(note, place.chapter, chapterLabel)}
                      onSave={({ text, tags, links }) =>
                        save(() =>
                          db.notes.update(id, {
                            text,
                            ...tagging(note, tags),
                            ...linkChange(note, links, place),
                          }),
                        )
                      }
                      onClose={() => setEditing(null)}
                    />
                  </div>
                ) : (
                  <div
                    className={`reveal relative rounded-xl py-3 pr-3 ${movable ? "pl-9" : "pl-4"} ${
                      note.pinned ? "bg-tint inset-ring inset-ring-leaf/35" : "border border-line bg-panel"
                    } ${id === lifted ? "z-1 shadow-[0_16px_34px_rgb(20_25_20/0.24)] outline-1 outline-leaf select-none" : ""} ${id === fresh ? "story-note" : ""}`}
                  >
                    {movable && (
                      <button
                        {...grip(id)}
                        aria-label="Move this note. Use the up and down arrow keys."
                        title="Drag to move"
                        className={`absolute top-1.5 left-0.5 grid h-10 w-8 touch-none place-items-center rounded-lg hover:text-ink ${
                          id === lifted ? "cursor-grabbing text-leaf" : "cursor-grab text-muted"
                        }`}
                      >
                        <GripIcon />
                      </button>
                    )}
                    <PinButton
                      pinned={!!note.pinned}
                      className="absolute top-1.5 right-1.5"
                      onClick={() => void save(() => pin(arranged, note, "storyRank"))}
                    />
                    {highlightsOf(note).map((h) => (
                      <button
                        key={`${h.chapter}:${h.start}:${h.end}`}
                        className="mb-1.5 block w-full pr-9 text-left hover:underline"
                        onClick={() => onOpenNote({ ...note, ...h })}
                      >
                        <Quote text={h.quote} color={h.color} />
                      </button>
                    ))}
                    {note.text && <LongText className="pr-9">{note.text}</LongText>}
                    <NoteTags note={note} className="mt-2" />
                    <div className="mt-1 flex items-center gap-5 text-[15px]">
                      <span className="min-w-0 flex-1 truncate text-muted">
                        {note.quote || (note.loose && !note.inChapter) ? (
                          `${note.quote ? "From" : "Written in"} ${chapterLabel(note.chapter)}`
                        ) : (
                          <button
                            className="min-h-8 hover:text-ink hover:underline"
                            title="Go to this page"
                            onClick={() => onOpenNote(note)}
                          >
                            Linked to {chapterLabel(note.chapter)}
                          </button>
                        )}
                      </span>
                      {unlinked(note) && (
                        <button
                          className="btn-text on-hover"
                          title={`Link to ${hereLabel}`}
                          onClick={() =>
                            void save(() =>
                              db.notes.update(id, linkChange(note, { page: true, chapter: false }, place)),
                            )
                          }
                        >
                          Link to page
                        </button>
                      )}
                      <button
                        className={`btn-text ${draftOf.note(bookId, id) in drafts ? "" : "on-hover"}`}
                        onClick={() => setEditing(id)}
                      >
                        {draftOf.note(bookId, id) in drafts ? "Continue editing" : "Edit"}
                      </button>
                      <button
                        className="btn-text on-hover mr-0"
                        onClick={async () => {
                          if (await mayDelete([note])) void save(async () => setDeleted(await remove([note])));
                        }}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                )}
              </li>
            </Fragment>
          );
        })}
      </ul>
      {some.more}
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
