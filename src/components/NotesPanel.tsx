"use client";

import { type ReactNode, useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { overBy } from "@/lib/limits";
import { PLAIN } from "@/lib/colors";
import { db } from "@/lib/db";
import { draftOf, useDrafts } from "@/lib/drafts";
import { finder, wordsOf } from "@/lib/find-notes";
import { mayDelete } from "@/lib/ask-first";
import { goingTo, linkChange, linkOf, newLink, unlinked } from "@/lib/note-link";
import { arrange, inMyOrder, pin, pinnedFirst } from "@/lib/note-order";
import { tagNote, tagsOf, useTags } from "@/lib/note-tags";
import { tagging } from "@/lib/tag-color";
import { isFull } from "@/lib/storage";
import { shortName } from "@/lib/story";
import { highlightsOf, withHighlights } from "@/lib/text";
import { allHighlights, brief, type Change, combine, type Keep, related, remove, together } from "@/lib/tidy";
import type { Note, Place, Source } from "@/lib/types";
import { useReorder } from "@/lib/use-reorder";
import { updateSettings, useSettings } from "@/lib/use-settings";
import { CombineDialog } from "./CombineDialog";
import { Found } from "./Found";
import { BinIcon, CrossIcon, DotsIcon, GripIcon, LensIcon, PageIcon, PencilIcon } from "./icons";
import { Some, useSome } from "./More";
import { NoteForm, type Written } from "./NoteForm";
import { PinButton } from "./PinButton";
import { Quote } from "./Quote";
import { PanelActions } from "./SidePanel";
import { Chevron } from "./story/parts";
import { NoteTags, TagLabel, TagPicker } from "./Tags";
import { Listener } from "./Listener";
import { TidyUp, type TidyUpProps } from "./TidyUp";
import { UndoBar } from "./UndoBar";

interface Props extends Pick<TidyUpProps, "book" | "chapters" | "marker" | "guide" | "onOpenPlace"> {
  open: boolean;
  notes: Note[];
  chapterTitle: (chapter: number) => string;
  /** Saves a new note. Resolves once it is stored. */
  onAdd: (written: Written) => Promise<void>;
  /** The page being read, and what to call it. */
  place: Place;
  hereLabel: string;
  /** Whether a note goes with the page on screen. */
  isHere: (note: Note) => boolean;
  /** A note to open for changing, numbered so that the same one can be asked for twice. */
  toEdit: { id: string; ask: number } | null;
  /** Shows a note on its page, or another of its highlights. */
  onOpenNote: (note: Note, at?: Source) => void;
  activeId: string | null;
  /** The reader's guesses, which go above their notes. */
  guesses: ReactNode;
  /** Opens every note on a page of its own. */
  onNotebook: () => void;
}

/** How many tags to filter by, and notes of a chapter, show before the rest are asked for. */
const TAGS_SHOWN = 8;
const NOTES_SHOWN = 10;

/** The notes on this page, then those of each chapter, folded away until they're wanted. */
export function NotesPanel(props: Props) {
  const { open, notes, chapterTitle, onAdd, onOpenNote, activeId, onNotebook, place, hereLabel, isHere, toEdit } =
    props;
  const { book, chapters, marker, guide, guesses, onOpenPlace } = props;
  const newKey = draftOf.newNote(book.id);
  const drafts = useDrafts();
  const tags = useTags(book.id);
  const { noteOrder, linkNotes, linkChapters } = useSettings();
  const chapterLabel = (chapter: number) => shortName(chapterTitle(chapter));

  const [writing, setWriting] = useState(false);
  /** What's being looked for, or null while the box is away. */
  const [query, setQuery] = useState<string | null>(null);
  const looking = !!query?.trim();
  /** The note that's opened up, and whether it's being changed. */
  const [picked, setPicked] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [tag, setTag] = useState<string | null>(null);
  /** Groups opened or shut by hand. */
  const [flipped, setFlipped] = useState<Record<string, boolean>>({});
  const [tidying, setTidying] = useState(false);
  /** The last change that can be undone, numbered so that a new one starts afresh. */
  const [last, setLast] = useState<{ change: Change; id: number } | null>(null);
  const changed = (change: Change) => setLast((old) => ({ change, id: (old?.id ?? 0) + 1 }));
  const forget = useCallback(() => setLast(null), []);
  const [failed, setFailed] = useState<string | null>(null);
  /** Ids of ticked notes, or null when not selecting. */
  const [ticked, setTicked] = useState<string[] | null>(null);
  const [asking, setAsking] = useState(false);
  const chosen = notes.filter((n) => ticked?.includes(n.id));

  // A tag that's been deleted, or taken off every note, would leave nothing to see.
  const used = tags.filter((t) => notes.some((n) => n.tags?.includes(t.id)));
  const filter = used.find((t) => t.id === tag)?.id;
  // The one that's on is never among those hidden.
  const chips = useSome([...used.filter((t) => t.id === filter), ...used.filter((t) => t.id !== filter)], TAGS_SHOWN);
  const has = finder(query ?? "");
  const shown = notes.filter((n) => (!filter || n.tags?.includes(filter)) && has(...wordsOf(n, tags)));
  const mine = noteOrder === "mine";

  const sorted = useMemo(() => pinnedFirst(inMyOrder(notes)), [notes]);
  const isPinned = (id: string) => !!notes.find((n) => n.id === id)?.pinned;
  const order = useReorder(
    sorted.map((n) => n.id),
    (ids, moved) =>
      void save(() =>
        arrange(
          ids.flatMap((id) => notes.find((n) => n.id === id) ?? []),
          moved,
        ),
      ),
    (ids) => [...ids.filter(isPinned), ...ids.filter((id) => !isPinned(id))],
  );

  const pinned = shown.filter((n) => n.pinned);
  const rest = shown.filter((n) => !n.pinned);
  const here = rest.filter(isHere);
  const nowhere = rest.filter(unlinked);
  const elsewhere = rest.filter((n) => !here.includes(n) && !unlinked(n));
  const inside = [...new Set(elsewhere.map((n) => n.chapter))].sort((a, b) => b - a);
  const groups: { id: string; name: string; notes: Note[]; shut?: boolean }[] = [
    { id: "pinned", name: "Pinned", notes: pinned },
    { id: "here", name: "On this page", notes: here },
    ...inside.map((chapter) => ({
      id: String(chapter),
      name: chapterTitle(chapter),
      notes: elsewhere.filter((n) => n.chapter === chapter),
      shut: chapter !== place.chapter,
    })),
    { id: "nowhere", name: "Not linked to a chapter", notes: nowhere },
  ].filter((g) => g.notes.length > 0);

  useEffect(() => {
    if (!toEdit) return;
    setEditing(toEdit.id);
    setPicked(toEdit.id);
  }, [toEdit]);
  useEffect(() => {
    if (activeId) setPicked(activeId);
  }, [activeId]);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (open && picked) root.current?.querySelector(`[data-note="${picked}"]`)?.scrollIntoView({ block: "nearest" });
  }, [open, picked]);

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

  async function combineChosen(keep: Keep) {
    setAsking(false);
    if (await save(async () => changed(await combine(chosen, together(chosen), keep)))) setTicked(null);
  }

  const rowOf = (note: Note, grip?: ReactNode) => {
    const [first, ...more] = highlightsOf(note);
    const isOpen = picked === note.id && !ticked;
    const half = draftOf.note(book.id, note.id) in drafts;
    if (editing === note.id && !ticked) {
      return (
        <div data-note={note.id} className="my-1 rounded-xl bg-shell p-3">
          {highlightsOf(note).map((h) => (
            <div key={`${h.chapter}:${h.start}`} className="mb-2">
              <Quote text={h.quote} color={h.color} />
              {more.length > 0 && (
                <button
                  className="min-h-8 text-sm text-muted hover:text-ink hover:underline"
                  onClick={() => {
                    const left = highlightsOf(note).filter(
                      (other) => other.start !== h.start || other.chapter !== h.chapter,
                    );
                    void save(async () => {
                      const after = withHighlights(note, left);
                      await db.notes.put(after);
                      changed({ label: `Removed the highlight on ${brief(h.quote)}`, before: [note], after: [after] });
                    });
                  }}
                >
                  Remove this highlight
                </button>
              )}
            </div>
          ))}
          <NoteForm
            bookId={book.id}
            draft={draftOf.note(book.id, note.id)}
            label="Your note"
            start={note}
            blank={!!first}
            link={linkOf(note, place.chapter, chapterLabel)}
            onSave={async ({ text, tags, links }) => {
              const saved = await save(() =>
                db.notes.update(note.id, {
                  text,
                  ...tagging(note, tags),
                  ...linkChange(note, links, place),
                }),
              );
              // Undoing an older change now could overwrite this one.
              if (saved) forget();
              return saved;
            }}
            onClose={() => setEditing(null)}
          />
        </div>
      );
    }
    const words = (
      <>
        {highlightsOf(note)
          .slice(0, isOpen ? undefined : 1)
          .map((h) => (
            <span
              key={`${h.chapter}:${h.start}`}
              className={`font-serif text-[15.5px] leading-normal text-muted ${isOpen ? "block" : "line-clamp-1"}`}
            >
              “<Found text={h.quote} query={query ?? ""} />”
            </span>
          ))}
        {note.text && (
          <span className={`leading-snug whitespace-pre-wrap wrap-break-word ${isOpen ? "block" : "line-clamp-2"}`}>
            <Found text={note.text} query={query ?? ""} />
          </span>
        )}
      </>
    );
    const dot = first ? (
      <span
        aria-hidden
        data-color={first.color ?? PLAIN}
        className="mark-dot mt-1.5 size-2.75 shrink-0 rounded-full border-2"
      />
    ) : (
      <span aria-hidden className="mt-1 -ml-px w-2.75 shrink-0 scale-85 text-muted">
        <PageIcon />
      </span>
    );
    if (ticked) {
      return (
        <label className="flex cursor-pointer items-start gap-2.5 rounded-xl px-2.5 py-2 hover:bg-shell">
          <input
            type="checkbox"
            className="mt-0.5 size-5 shrink-0 accent-leaf"
            checked={ticked.includes(note.id)}
            onChange={(e) => setTicked(e.target.checked ? [...ticked, note.id] : ticked.filter((id) => id !== note.id))}
          />
          <span className="min-w-0 flex-1">{words}</span>
        </label>
      );
    }
    return (
      <article
        data-note={note.id}
        className={`reveal relative flex items-start gap-2.5 rounded-xl px-2.5 py-2 ${isOpen ? "my-1 bg-shell" : "hover:bg-shell"} ${note.id === activeId ? "bg-notice" : ""}`}
      >
        {grip}
        {dot}
        <div className="min-w-0 flex-1">
          <button
            aria-expanded={isOpen}
            className="block w-full text-left"
            onClick={() => setPicked(isOpen ? null : note.id)}
          >
            {words}
          </button>
          {tagsOf(note.tags, tags).length > 0 && <NoteTags note={note} className="mt-1.5" />}
          {isOpen && (
            <>
              {mine && <p className="mt-1.5 text-sm text-muted">{chapterTitle(note.chapter)}</p>}
              {related(note, notes).map((other) => (
                <button
                  key={other.id}
                  className="mt-1 block min-h-8 w-full truncate text-left text-sm text-muted hover:text-ink hover:underline"
                  onClick={() => setPicked(other.id)}
                >
                  Linked: {other.text || `“${other.quote}”`}
                </button>
              ))}
              <div className="mt-1 -mr-1.5 flex items-center">
                <button
                  className="btn-text min-w-0 truncate text-[15px]"
                  title={unlinked(note) ? `Link to ${hereLabel}` : undefined}
                  onClick={() =>
                    unlinked(note)
                      ? void save(() =>
                          db.notes.update(note.id, linkChange(note, { page: true, chapter: false }, place)),
                        )
                      : onOpenNote(note)
                  }
                >
                  {unlinked(note) ? "Link to page" : goingTo(note, chapterLabel)}
                </button>
                {tagsOf(note.tags, tags).length === 0 && (
                  <TagPicker bookId={book.id} has={note.tags} onPick={(id) => void save(() => tagNote(note, id))} />
                )}
                <span className="ml-auto flex shrink-0">
                  <button
                    aria-label={half ? "Continue editing" : "Edit"}
                    title={half ? "You have unsaved changes" : "Edit"}
                    className={`btn-icon ${half ? "text-leaf" : ""}`}
                    onClick={() => setEditing(note.id)}
                  >
                    <PencilIcon />
                  </button>
                  <PinButton
                    pinned={!!note.pinned}
                    className="opacity-100!"
                    onClick={() =>
                      void save(() =>
                        // By chapter there's no arrangement to change.
                        mine
                          ? pin(sorted, note, "rank")
                          : db.notes.update(note.id, { pinned: note.pinned ? undefined : true }),
                      )
                    }
                  />
                  <button
                    aria-label="Delete"
                    title="Delete"
                    className="btn-icon"
                    onClick={async () => {
                      if (await mayDelete([note])) void save(async () => changed(await remove([note])));
                    }}
                  >
                    <BinIcon />
                  </button>
                </span>
              </div>
            </>
          )}
        </div>
      </article>
    );
  };

  return (
    <div ref={root} className="-mx-2.5">
      <PanelActions>
        <button className="btn-text mx-0 text-[15px] whitespace-nowrap" onClick={onNotebook}>
          Open notebook
        </button>
        {notes.length > 0 && (
          <Menu>
            {(close) => (
              <>
                {(
                  [
                    ["book", "By chapter"],
                    ["mine", "My own order"],
                  ] as const
                ).map(([id, name]) => (
                  <Choice
                    key={id}
                    on={noteOrder === id}
                    onClick={() => {
                      updateSettings({ noteOrder: id });
                      close();
                    }}
                  >
                    {name}
                  </Choice>
                ))}
                <hr className="my-1.5 border-line" />
                <Choice
                  onClick={() => {
                    setTicked(ticked ? null : []);
                    close();
                  }}
                >
                  {ticked ? "Stop selecting" : "Select notes"}
                </Choice>
                <Choice
                  on={tidying}
                  onClick={() => {
                    setTidying(!tidying);
                    close();
                  }}
                >
                  Tidy up suggestions
                </Choice>
              </>
            )}
          </Menu>
        )}
      </PanelActions>

      <div className="px-2.5">
        {writing || newKey in drafts ? (
          <NoteForm
            bookId={book.id}
            draft={newKey}
            label="Write a note"
            link={newLink({ page: linkNotes, chapter: linkChapters }, place.chapter, chapterLabel)}
            onLink={({ page, chapter }) => updateSettings({ linkNotes: page, linkChapters: chapter })}
            onSave={(written) => save(() => onAdd(written))}
            onClose={() => setWriting(false)}
          />
        ) : (
          <div className="flex items-end gap-2">
            <div className="min-w-0 flex-1">
              <Listener
                mood={notes.length === 0 ? "pointing" : "idle"}
                says={notes.length === 0 ? "Write one here, or select words on the page" : "Anything to jot down?"}
              >
                <button
                  className="flex min-h-11 w-full items-center gap-2.5 rounded-[10px] px-3.5 text-left text-muted hover:text-leaf"
                  onClick={() => setWriting(true)}
                >
                  <PencilIcon />
                  Write a note
                </button>
              </Listener>
            </div>
            {notes.length > 0 && query === null && (
              <button
                aria-label="Search your notes"
                title="Search your notes"
                className="grid size-12 shrink-0 place-items-center rounded-[14px] border border-edge bg-page text-muted hover:border-leaf hover:text-leaf"
                onClick={() => setQuery("")}
              >
                <LensIcon />
              </button>
            )}
          </div>
        )}
        {query !== null && (
          <div className="mt-2.5">
            <Listener
              mood={!looking ? "listening" : shown.length === 0 ? "sorry" : "found"}
              says={
                !looking
                  ? "What are you looking for?"
                  : shown.length === 0
                    ? "No notes have that in them"
                    : "Here you go"
              }
              size={84}
            >
              <input
                // Opened to be typed in.
                autoFocus
                aria-label="Search your notes"
                placeholder="Search your notes"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key !== "Escape") return;
                  e.stopPropagation();
                  setQuery(null);
                }}
                className="block min-h-11 w-full rounded-[10px] bg-transparent pr-28 pl-3.5 outline-none placeholder:text-muted placeholder:opacity-100"
              />
              <span className="absolute inset-y-0 right-0.5 flex items-center">
                <span role="status" className="text-sm text-muted">
                  {looking && (shown.length === 1 ? "1 note" : `${shown.length} notes`)}
                </span>
                <button
                  aria-label="Stop searching"
                  title="Stop searching"
                  className="btn-icon"
                  onClick={() => setQuery(null)}
                >
                  <CrossIcon size={14} />
                </button>
              </span>
            </Listener>
          </div>
        )}
      </div>

      {!looking && guesses}

      {tidying && (
        <div className="px-2.5">
          <TidyUp {...{ book, chapters, marker, guide, onOpenPlace, notes, chapterTitle, save }} onDone={changed} />
        </div>
      )}

      {used.length > 0 && (
        <div
          role="group"
          aria-label="Show notes with a tag"
          className="mt-3 flex flex-wrap items-center gap-1.5 px-2.5"
        >
          {chips.shown.map((t) => (
            <button
              key={t.id}
              aria-pressed={t.id === filter}
              className="max-w-full rounded-md outline-offset-1 aria-pressed:outline-2 aria-pressed:outline-leaf"
              onClick={() => setTag(t.id === filter ? null : t.id)}
            >
              <TagLabel name={t.name} shade={t.shade} className="pointer-coarse:h-9" />
            </button>
          ))}
          {chips.more}
        </div>
      )}

      {notes.length === 0 ? (
        <div className="mt-5 px-2.5 text-muted">
          <p>
            Your notes for this book will show here. Select text on the page to highlight it or write a note about it.
          </p>
        </div>
      ) : mine && !filter && !looking && !ticked ? (
        <ul ref={order.list} className="relative mt-2">
          {order.shown.map((id) => {
            const note = notes.find((n) => n.id === id);
            return (
              note && (
                <li
                  key={id}
                  data-item={id}
                  className={
                    id === order.lifted
                      ? "relative z-1 rounded-xl bg-panel shadow-[0_16px_34px_rgb(20_25_20/0.24)] outline-1 outline-leaf select-none"
                      : ""
                  }
                >
                  {rowOf(
                    note,
                    notes.length > 1 && (
                      <button
                        {...order.grip(id)}
                        aria-label="Move this note. Use the up and down arrow keys."
                        title="Drag to move"
                        className="-my-1 -ml-1.5 grid h-8 w-5 shrink-0 cursor-grab touch-none place-items-center text-muted hover:text-ink"
                      >
                        <GripIcon />
                      </button>
                    ),
                  )}
                </li>
              )
            );
          })}
        </ul>
      ) : (
        <div className="mt-2">
          {groups.length === 0 && <p className="mt-3 px-2.5 text-muted">No notes have that in them.</p>}
          {groups.map(({ id, name, notes, shut }) => {
            // Whatever is being looked for, or at, is never folded away.
            const forced = !!filter || looking || !!ticked || notes.some((n) => n.id === editing || n.id === activeId);
            const isOpen = forced || (flipped[id] ?? !shut);
            return (
              <section key={id}>
                <h3>
                  <button
                    aria-expanded={isOpen}
                    className="flex min-h-10.5 w-full items-center gap-2 rounded-lg px-2.5 text-left font-semibold hover:bg-shell"
                    onClick={() => setFlipped({ ...flipped, [id]: !isOpen })}
                  >
                    <Chevron className={`text-muted ${isOpen ? "" : "-rotate-90"}`} />
                    <span className="min-w-0 flex-1 truncate">{name}</span>
                    <span className="font-normal text-muted">{notes.length}</span>
                  </button>
                </h3>
                {isOpen && (
                  <Some list={notes} most={forced ? Infinity : NOTES_SHOWN} what="notes">
                    {(some) => (
                      <ul>
                        {some.map((note) => (
                          <li key={note.id}>{rowOf(note)}</li>
                        ))}
                      </ul>
                    )}
                  </Some>
                )}
              </section>
            );
          })}
        </div>
      )}

      {/* Kept in view, since the note or suggestion that changed can be anywhere in the list. */}
      <div role="status" className="sticky bottom-0 z-1 mt-4 px-2.5">
        {failed && <p className="mb-2 rounded-lg border border-edge bg-notice px-4 py-3 shadow-lg">{failed}</p>}
        {ticked ? (
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-edge bg-panel px-3 py-2.5 shadow-lg">
            <span className="min-w-0 flex-1">
              {chosen.length === 0 ? "None selected" : `${chosen.length} selected`}
            </span>
            <button className="btn-main px-3.5" disabled={chosen.length < 2} onClick={() => setAsking(true)}>
              Combine
            </button>
            <button
              className="btn-plain px-3.5"
              disabled={chosen.length === 0}
              onClick={async () => {
                if (!(await mayDelete(chosen))) return;
                if (await save(async () => changed(await remove(chosen)))) setTicked(null);
              }}
            >
              Delete
            </button>
            <button className="btn-text mx-0" onClick={() => setTicked(null)}>
              Cancel
            </button>
          </div>
        ) : (
          last && <UndoBar key={last.id} change={last.change} visible={open} save={save} onGone={forget} />
        )}
      </div>

      {asking && (
        <CombineDialog
          count={chosen.length}
          passages={allHighlights(chosen)}
          over={overBy(together(chosen), ...chosen.map((n) => n.text))}
          onCombine={(keep) => void combineChosen(keep)}
          onCancel={() => setAsking(false)}
        />
      )}
    </div>
  );
}

function Menu({ children }: { children: (close: () => void) => ReactNode }) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  return (
    <>
      <button
        ref={button}
        type="button"
        popoverTarget={id}
        aria-label="More for your notes"
        title="Order, select and tidy up"
        className="btn-icon"
      >
        <DotsIcon />
      </button>
      <div
        ref={menu}
        id={id}
        popover="auto"
        onBeforeToggle={() => {
          const { bottom, right } = button.current!.getBoundingClientRect();
          menu.current!.style.top = `${bottom + 4}px`;
          menu.current!.style.right = `${document.documentElement.clientWidth - right}px`;
        }}
        className="story-menu fixed inset-auto m-0 w-60 rounded-xl border border-line bg-panel p-1.5 text-ink shadow-xl"
      >
        {children(() => menu.current?.hidePopover())}
      </div>
    </>
  );
}

function Choice({ on, onClick, children }: { on?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      className="grid min-h-10.5 w-full grid-cols-[1.4rem_1fr] items-center rounded-lg px-3 text-left font-semibold hover:bg-tint"
      onClick={onClick}
    >
      <span aria-hidden className="text-leaf">
        {on && "✓"}
      </span>
      <span>{children}</span>
    </button>
  );
}
