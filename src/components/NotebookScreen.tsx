"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { type ReactNode, useEffect, useId, useMemo, useRef, useState } from "react";
import { authorOf, titleOf } from "@/lib/books";
import { type Color, PLAIN } from "@/lib/colors";
import { db } from "@/lib/db";
import { draftOf, useDrafts } from "@/lib/drafts";
import { type Notebook, toMarkdown, toPlain, toWord } from "@/lib/export-notes";
import { savedName, type Guide } from "@/lib/guide";
import { finder, wordsOf } from "@/lib/find-notes";
import { mayDelete } from "@/lib/ask-first";
import { goingTo, linkChange, linkOf, newLink, unlinked } from "@/lib/note-link";
import { arrange, inMyOrder, pin, pinnedFirst } from "@/lib/note-order";
import { tagNote, tagsOf, useTags } from "@/lib/note-tags";
import {
  BOOK_GROUPS,
  type BookGroup,
  type BookView,
  NOTE_FONTS,
  NOTE_SIZES,
  type NoteFont,
  type NoteSize,
  type Paper,
  PAPERS,
} from "@/lib/settings";
import { shortName } from "@/lib/story";
import { highlightsOf } from "@/lib/text";
import { recolor, remove } from "@/lib/tidy";
import type { Book, Note, Place, Source, Word } from "@/lib/types";
import { offerUndo } from "@/lib/undo";
import { useBackStep } from "@/lib/use-back-step";
import { useReorder } from "@/lib/use-reorder";
import { updateSettings, useSettings } from "@/lib/use-settings";
import { tagColor, tagging } from "@/lib/tag-color";
import { useThemes } from "@/lib/use-themes";
import { Backdrop } from "./Backdrop";
import { BinIcon, ExportIcon, GripIcon, NotebookIcon, SlidersIcon } from "./icons";
import { Listener } from "./Listener";
import { ModuleBar } from "./ModuleBar";
import { LongText, useSome } from "./More";
import { NoteForm, type Written } from "./NoteForm";
import { PinButton } from "./PinButton";
import { Switch } from "./settings/fields";
import { SortMenu } from "./SortMenu";
import { TagManager } from "./TagManager";
import { NoteTags, TagChip, TagLabel, TagPicker } from "./Tags";
import { openThemeEditor } from "./ThemeEditor";
import "./notebook.css";

export type NotebookTab = "notes" | "words";

const TABS: { id: NotebookTab; label: string }[] = [
  { id: "notes", label: "Notes" },
  { id: "words", label: "My Words" },
];

const GROUP_NAMES: Record<BookGroup, string> = {
  chapter: "By chapter",
  tag: "By tag",
  color: "By color",
  newest: "Newest first",
  mine: "My own order",
};

interface Props {
  book: Book;
  notes: Note[];
  guide: Guide;
  /** What to open with. */
  start: NotebookTab;
  chapterTitle: (chapter: number) => string;
  /** The page being read, and what to call it. */
  place: Place;
  hereLabel: string;
  onAdd: (written: Written) => Promise<void>;
  onOpenNote: (note: Note, at?: Source) => void;
  onOpenWord: (word: Word) => void;
  onClose: () => void;
}

/** How many tags, or books with words, show before the rest are asked for. */
const FILTERS_SHOWN = 10;

const colorsOf = (note: Note): Color[] => [...new Set(highlightsOf(note).map((h) => h.color ?? PLAIN))];

/** What the notes are narrowed down to. */
type Only = { kind: "tag"; id: string } | { kind: "color"; id: Color | "none" } | { kind: "about" } | null;

/** Every note and saved word of a book on one page, to look through, change, arrange and take elsewhere. */
export function NotebookScreen(props: Props) {
  const { book, notes, guide, start, chapterTitle, place, hereLabel, onAdd, onOpenNote, onOpenWord, onClose } = props;
  const [tab, setTab] = useState<NotebookTab>(start);
  const [only, setOnly] = useState<Only>(null);
  const [query, setQuery] = useState("");
  const [writing, setWriting] = useState(false);
  const newNote = useRef<HTMLElement>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [managing, setManaging] = useState(false);
  const settings = useSettings();
  const { bookView: view, bookGroup: group } = settings;
  const tags = useTags(book.id);
  const drafts = useDrafts();
  const { all, inks, labelOf } = useThemes(book.id);
  const words = useLiveQuery(async () => (await db.words.toArray()).sort((a, b) => b.createdAt - a.createdAt));
  const books = useLiveQuery(() => db.books.toArray());
  /** The book whose words are showing, or null for every book's. */
  const [shelf, setShelf] = useState<string | null>(book.id);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => root.current?.focus(), []);
  useBackStep(true, false, onClose);
  const leave = useRef(onClose);
  useEffect(() => {
    leave.current = onClose;
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof Element && e.target.closest("textarea, input:not([type=search])");
      if (e.key !== "Escape" || e.defaultPrevented || typing) return;
      // Whatever is open on top closes first.
      if (!document.querySelector("dialog[open], :popover-open")) leave.current();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
  const newKey = draftOf.newNote(book.id);
  const chapterLabel = (chapter: number) => shortName(chapterTitle(chapter));

  /** What the reader calls whoever a note is about. */
  const aboutOf = ({ about }: Note) => {
    if (!about || about.kind === "chapter") return "";
    const entries = about.kind === "character" ? guide.characters : guide.places;
    return entries.find((e) => savedName(e) === about.name)?.name ?? about.name;
  };
  const tagList = useSome(tags, FILTERS_SHOWN);
  const wanted = query.trim();
  const has = finder(query);
  const fits = (n: Note) =>
    only === null ||
    (only.kind === "tag"
      ? !!n.tags?.includes(only.id)
      : only.kind === "about"
        ? aboutOf(n) !== ""
        : only.id === "none"
          ? highlightsOf(n).length === 0
          : colorsOf(n).includes(only.id));
  const shown = notes.filter((n) => fits(n) && has(aboutOf(n), ...wordsOf(n, tags)));
  const placed = shown.filter((n) => !unlinked(n));
  const chapters = [
    ...[...new Set(placed.map((n) => n.chapter))].map((chapter) => ({
      chapter,
      name: chapterTitle(chapter),
      notes: placed.filter((n) => n.chapter === chapter),
    })),
    { chapter: -1, name: "Not linked to a chapter", notes: shown.filter(unlinked) },
  ].filter((c) => c.notes.length > 0);
  const counts = useMemo(() => {
    const all = new Map<Color | "none", number>();
    for (const note of notes) {
      const colors = colorsOf(note);
      for (const c of colors.length > 0 ? colors : (["none"] as const)) all.set(c, (all.get(c) ?? 0) + 1);
    }
    return all;
  }, [notes]);
  const withAbout = notes.filter((n) => aboutOf(n) !== "").length;

  const sorted = useMemo(() => pinnedFirst(inMyOrder(notes)), [notes]);
  const isPinned = (id: string) => !!notes.find((n) => n.id === id)?.pinned;
  const order = useReorder(
    sorted.map((n) => n.id),
    (ids, moved) =>
      void arrange(
        ids.flatMap((id) => notes.find((n) => n.id === id) ?? []),
        moved,
      ),
    (ids) => [...ids.filter(isPinned), ...ids.filter((id) => !isPinned(id))],
  );
  /** Only the whole list can be arranged. */
  const movable = group === "mine" && only === null && !wanted && view !== "cards" && notes.length > 1;

  let groups: { id: string; name: ReactNode; notes: Note[] }[];
  if (group === "chapter") {
    groups = chapters.map((c) => ({ id: `c${c.chapter}`, name: c.name, notes: pinnedFirst(c.notes) }));
  } else if (group === "tag") {
    groups = [
      ...tags.map((t) => ({ id: t.id, name: <TagChip tag={t} />, notes: shown.filter((n) => n.tags?.includes(t.id)) })),
      { id: "none", name: "No tag", notes: shown.filter((n) => tagsOf(n.tags, tags).length === 0) },
    ];
  } else if (group === "color") {
    const ids = [...all.flatMap((t) => t.inks).map((i) => i.id), ...tags.map((t) => tagColor(t.id))];
    groups = [
      ...[...new Set(ids)].map((id) => ({
        id,
        name: labelOf(id),
        notes: shown.filter((n) => colorsOf(n).includes(id)),
      })),
      { id: "none", name: "No highlight", notes: shown.filter((n) => highlightsOf(n).length === 0) },
    ];
  } else {
    const list =
      group === "newest"
        ? pinnedFirst([...shown].sort((a, b) => b.createdAt - a.createdAt))
        : order.shown.flatMap((id) => shown.find((n) => n.id === id) ?? []);
    groups = [{ id: group, name: "", notes: list }];
  }
  groups = groups.filter((g) => g.notes.length > 0);

  const ours = (words ?? []).filter((w) => shelf === null || w.bookId === shelf);
  const found = ours.filter((w) => has(w.word, w.meaning, w.sentence));
  const missed = (tab === "notes" ? shown : found).length === 0;
  // This book comes first, even before it has any.
  const withWords = (books ?? [])
    .map((b) => ({ id: b.id, name: titleOf(b), count: (words ?? []).filter((w) => w.bookId === b.id).length }))
    .filter((b) => b.count > 0 || b.id === book.id)
    .sort((a, b) => Number(b.id === book.id) - Number(a.id === book.id) || a.name.localeCompare(b.name));
  const shelfList = useSome(withWords, FILTERS_SHOWN);
  const notebook: Notebook = {
    title: titleOf(book),
    author: authorOf(book),
    chapters,
    tagsOf: (note) => tagsOf(note.tags, tags).map((t) => t.name),
  };

  const cardOf = (note: Note) => {
    const highlights = highlightsOf(note);
    if (editing === note.id) {
      return (
        <article data-spring-box className="note-card font-sans text-base" data-pinned={!!note.pinned}>
          {highlights.map((h) => (
            <p key={`${h.chapter}:${h.start}`} className="mb-2 font-serif text-lg leading-[1.65]">
              <span data-color={h.color ?? PLAIN} className="marked box-decoration-clone py-0.5">
                {h.quote}
              </span>
            </p>
          ))}
          <NoteForm
            bookId={book.id}
            draft={draftOf.note(book.id, note.id)}
            label="Your note"
            start={note}
            blank={highlights.length > 0}
            link={linkOf(note, place.chapter, chapterLabel)}
            onSave={async ({ text, tags, links }) => {
              await db.notes.update(note.id, {
                text,
                ...tagging(note, tags),
                ...linkChange(note, links, place),
              });
              return true;
            }}
            onClose={() => setEditing(null)}
            aside={
              highlights.length > 0 && (
                <span role="group" aria-label="Highlight color" className="flex">
                  {inks.map((ink) => (
                    <button
                      key={ink.id}
                      type="button"
                      title={labelOf(ink.id)}
                      aria-label={`Highlight ${labelOf(ink.id).toLowerCase()}`}
                      aria-pressed={colorsOf(note).includes(ink.id)}
                      className="grid h-10 w-8 place-items-center"
                      onClick={async () => {
                        for (const h of highlights) {
                          const now = await db.notes.get(note.id);
                          if (now) await recolor(now, h, ink.id);
                        }
                      }}
                    >
                      <span
                        data-color={ink.id}
                        className={`mark-dot size-5.5 rounded-full border-2 ${colorsOf(note).includes(ink.id) ? "outline-2 outline-offset-1 outline-leaf" : ""}`}
                      />
                    </button>
                  ))}
                </span>
              )
            }
          />
        </article>
      );
    }
    const about = aboutOf(note);
    const half = draftOf.note(book.id, note.id) in drafts;
    const tagged = settings.showTags && tagsOf(note.tags, tags).length > 0;
    const where =
      settings.showPlaces &&
      [
        about && `About ${about.replace(/^(The|An?) /, (w) => w.toLowerCase())}`,
        // It's at the top of them all.
        group !== "chapter" && !unlinked(note) && chapterLabel(note.chapter),
      ]
        .filter(Boolean)
        .join(", ");
    return (
      <article className="note-card reveal" data-pinned={!!note.pinned}>
        {(settings.showPassages || !note.text) &&
          highlights.map((h) => (
            <button
              key={`${h.chapter}:${h.start}:${h.end}`}
              className="mb-1 block text-left font-serif leading-[1.65]"
              title="Go to this passage"
              onClick={() => onOpenNote(note, h)}
            >
              <span data-color={h.color ?? PLAIN} className="marked box-decoration-clone py-0.5">
                {h.quote}
              </span>
            </button>
          ))}
        {note.text && <LongText className="leading-normal">{note.text}</LongText>}
        {(tagged || where) && (
          <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 font-sans text-[15px] text-muted print:text-sm">
            {tagged && <NoteTags note={note} />}
            {where && <span className="ml-auto min-w-0 truncate">{where}</span>}
          </div>
        )}
        {/* Over the corner of the note, so that notes are no taller for having buttons. A finger can't point. */}
        <div className="note-actions">
          {settings.showTags && !tagged && (
            <TagPicker bookId={book.id} has={note.tags} onPick={(id) => void tagNote(note, id)} quiet />
          )}
          <button className={`btn-text mx-0 ${half ? "" : "on-hover"}`} onClick={() => setEditing(note.id)}>
            {half ? "Continue editing" : "Edit"}
          </button>
          <button
            className="btn-text on-hover mx-0"
            title={unlinked(note) ? `Link to ${hereLabel}` : undefined}
            onClick={() =>
              unlinked(note)
                ? void db.notes.update(note.id, linkChange(note, { page: true, chapter: false }, place))
                : onOpenNote(note)
            }
          >
            {unlinked(note) ? "Link to page" : goingTo(note, chapterLabel)}
          </button>
          <button
            aria-label="Delete"
            title="Delete"
            className="btn-icon on-hover"
            onClick={async () => {
              if (!(await mayDelete([note]))) return;
              const { label, before } = await remove([note]);
              offerUndo(label, () => db.notes.bulkPut(before));
            }}
          >
            <BinIcon />
          </button>
          <PinButton
            pinned={!!note.pinned}
            onClick={() =>
              void (group === "mine"
                ? pin(sorted, note, "rank")
                : db.notes.update(note.id, { pinned: note.pinned ? undefined : true }))
            }
          />
        </div>
      </article>
    );
  };

  return (
    <div
      ref={root}
      role="region"
      aria-label="Notebook"
      tabIndex={-1}
      data-over
      className="notebook fixed inset-0 top-15.25 z-30 flex flex-col bg-shell outline-none max-sm:bottom-14"
    >
      <ModuleBar
        icon={<NotebookIcon />}
        name="Notebook"
        tabs={TABS}
        tab={tab}
        onTab={(id) => {
          setTab(id);
          setQuery("");
        }}
        onClose={onClose}
      />
      <div className="relative isolate min-h-0 flex-1 md:px-[clamp(1.5rem,7.8vw,6.25rem)] md:pt-4.5 md:pb-5.5 print:p-0">
        <div className="absolute inset-0 -z-1 max-md:hidden print:hidden">
          <Backdrop column={860} sheet={false} />
        </div>
        <div className="mx-auto h-full max-w-[1180px] overflow-hidden bg-panel max-md:overflow-y-auto md:grid md:grid-cols-[248px_minmax(0,1fr)] md:rounded-xl md:border md:border-line md:shadow-[0_18px_44px_-22px_rgb(10_30_20/0.45)] print:block print:h-auto print:overflow-visible print:border-0 print:shadow-none">
          <nav
            data-spring-box
            aria-label={tab === "notes" ? "Which notes to show" : "Whose words to show"}
            className="border-line px-3 py-3 max-md:border-b md:overflow-y-auto md:border-r md:py-4 md:[scrollbar-width:thin] print:hidden"
          >
            <Listener
              roomy
              mood={query.trim() ? (missed ? "sorry" : "found") : "idle"}
              says={
                query.trim()
                  ? missed
                    ? "Nothing matches that"
                    : "Here you go"
                  : tab === "notes"
                    ? "Looking for a note?"
                    : "Looking for a word?"
              }
              beat={query.length}
              size={84}
            >
              <input
                type="search"
                aria-label={tab === "notes" ? "Find a note" : "Find a word"}
                placeholder={tab === "notes" ? "Find a note" : "Find a word"}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="block min-h-11 w-full rounded-[10px] bg-transparent px-3 outline-none placeholder:text-muted placeholder:opacity-100"
              />
            </Listener>
            {tab === "notes" && (
              <div className="mt-2 max-md:-mx-3 max-md:flex max-md:items-center max-md:gap-1 max-md:overflow-x-auto max-md:px-3 max-md:*:shrink-0 max-md:[scrollbar-width:none]">
                <Filter on={only === null} label="All notes" count={notes.length} onClick={() => setOnly(null)} />
                <Heading action="Edit tags" title="Rename, recolor and delete tags" onAction={() => setManaging(true)}>
                  Tags
                </Heading>
                {tagList.shown.map((t) => (
                  <Filter
                    key={t.id}
                    on={only?.kind === "tag" && only.id === t.id}
                    label={<TagLabel name={t.name} shade={t.shade} />}
                    count={notes.filter((n) => n.tags?.includes(t.id)).length}
                    onClick={() => setOnly({ kind: "tag", id: t.id })}
                  />
                ))}
                {tagList.more}
                {tags.length === 0 && (
                  <p className="px-2.5 text-[15px] text-muted max-md:hidden">
                    Select a passage and choose Tag, or type # while writing a note.
                  </p>
                )}
                <Heading action="Themes" title="Highlight themes and colors" onAction={() => openThemeEditor(book.id)}>
                  Highlight color
                </Heading>
                <div className="flex flex-wrap items-center gap-0.5 px-1 max-md:flex-nowrap max-md:px-0">
                  {[...all.flatMap((t) => t.inks).map((i) => i.id), "none"]
                    .filter((id) => counts.has(id))
                    .map((id) => {
                      const on = only?.kind === "color" && only.id === id;
                      const name = id === "none" ? "No highlight" : labelOf(id);
                      return (
                        <button
                          key={id}
                          aria-label={`${name}, ${counts.get(id)}`}
                          title={`${name} (${counts.get(id)})`}
                          aria-pressed={on}
                          className="grid size-9 place-items-center rounded-lg hover:bg-shell aria-pressed:bg-note"
                          onClick={() => setOnly(on ? null : { kind: "color", id })}
                        >
                          <span
                            aria-hidden
                            data-color={id === "none" ? undefined : id}
                            className={`size-5 rounded-full border-2 ${id === "none" ? "border-dashed border-edge" : "mark-dot"}`}
                          />
                        </button>
                      );
                    })}
                </div>
                {withAbout > 0 && (
                  <>
                    <Heading>About</Heading>
                    <Filter
                      on={only?.kind === "about"}
                      label="Characters and places"
                      count={withAbout}
                      onClick={() => setOnly({ kind: "about" })}
                    />
                  </>
                )}
              </div>
            )}
            {tab === "words" && withWords.length > 0 && (
              <div className="mt-2 max-md:-mx-3 max-md:flex max-md:items-center max-md:gap-1 max-md:overflow-x-auto max-md:px-3 max-md:*:shrink-0 max-md:[scrollbar-width:none]">
                <Filter
                  on={shelf === null}
                  label="Every book"
                  count={(words ?? []).length}
                  onClick={() => setShelf(null)}
                />
                {shelfList.shown.map((b) => (
                  <Filter
                    key={b.id}
                    on={shelf === b.id}
                    label={b.name}
                    count={b.count}
                    onClick={() => setShelf(b.id)}
                  />
                ))}
                {shelfList.more}
              </div>
            )}
          </nav>

          {tab === "notes" ? (
            <div className="flex min-h-0 min-w-0 flex-col">
              <div className="flex items-center gap-2 border-b border-line flex-wrap px-4 py-2.5 md:px-6 print:hidden">
                {/* A phone has this under Customize, so that the notes start higher up. */}
                <span className="contents max-md:hidden">
                  <Segments
                    label="Layout"
                    value={view}
                    options={VIEW_NAMES}
                    onChange={(bookView) => updateSettings({ bookView })}
                  />
                </span>
                <SortMenu
                  names={GROUP_NAMES}
                  order={BOOK_GROUPS.includes(group) ? group : "chapter"}
                  onChange={(bookGroup) => updateSettings({ bookGroup })}
                />
                <Customize />
                <span className="ml-auto flex shrink-0 items-center gap-2">
                  {notes.length > 0 && <ExportMenu notebook={notebook} />}
                  <button
                    className="btn-main px-4 whitespace-nowrap"
                    onClick={() => {
                      setWriting(true);
                      // It may already be open, with something half written in it.
                      const box = newNote.current?.querySelector("textarea");
                      box?.scrollIntoView({ block: "nearest" });
                      box?.focus();
                    }}
                  >
                    New note
                  </button>
                </span>
              </div>
              <div
                className="note-paper min-h-0 flex-1 px-4 pt-4 pb-10 md:overflow-y-auto md:px-8 print:overflow-visible"
                data-paper={settings.paper}
                style={{
                  fontFamily: NOTE_FONTS[settings.noteFont].family,
                  fontSize: NOTE_SIZES[settings.noteSize],
                }}
              >
                <h2 className="mb-4 hidden font-serif text-3xl font-semibold print:block">{titleOf(book)}</h2>
                {(writing || newKey in drafts) && (
                  <article ref={newNote} data-spring-box className="note-card mb-4 font-sans text-base print:hidden">
                    <NoteForm
                      bookId={book.id}
                      draft={newKey}
                      label="Write a note"
                      link={newLink(
                        { page: settings.linkNotes, chapter: settings.linkChapters },
                        place.chapter,
                        chapterLabel,
                      )}
                      onLink={({ page, chapter }) => updateSettings({ linkNotes: page, linkChapters: chapter })}
                      onSave={async (written) => {
                        await onAdd(written);
                        return true;
                      }}
                      onClose={() => setWriting(false)}
                    />
                  </article>
                )}
                {groups.length === 0 ? (
                  <Empty>
                    {notes.length === 0
                      ? "Select words on the page to highlight them or write about them. Everything you keep shows here."
                      : "No notes match that."}
                  </Empty>
                ) : (
                  groups.map(({ id, name, notes }) => (
                    <section key={id} className="mb-7">
                      {name && (
                        <h2 className="mb-2.5 flex items-baseline gap-2.5 font-serif text-xl font-semibold">
                          {name}
                          <span className="font-sans text-[15px] font-normal text-muted print:hidden">
                            {notes.length}
                          </span>
                        </h2>
                      )}
                      <ul ref={movable ? order.list : undefined} className="note-list relative" data-view={view}>
                        {notes.map((note) => (
                          <li
                            key={note.id}
                            data-item={note.id}
                            className={`break-inside-avoid ${movable ? "flex items-start gap-1" : ""} ${note.id === order.lifted ? "relative z-1 rounded-xl bg-panel shadow-[0_16px_34px_rgb(20_25_20/0.24)] outline-1 outline-leaf select-none" : ""}`}
                          >
                            {movable && (
                              <button
                                {...order.grip(note.id)}
                                aria-label="Move this note. Use the up and down arrow keys."
                                title="Drag to move"
                                className="mt-3 -ml-5 grid h-9 w-6 shrink-0 cursor-grab touch-none place-items-center text-muted hover:text-ink max-md:ml-0"
                              >
                                <GripIcon />
                              </button>
                            )}
                            <div className="min-w-0 flex-1">{cardOf(note)}</div>
                          </li>
                        ))}
                      </ul>
                    </section>
                  ))
                )}
              </div>
            </div>
          ) : (
            <div className="px-4.5 pt-3 pb-10 md:overflow-y-auto md:px-9 md:pt-5 print:overflow-visible">
              {found.length === 0 ? (
                <Empty>
                  {ours.length
                    ? "No words match that."
                    : "Words you look up are kept here, with the sentence you met them in."}
                </Empty>
              ) : (
                <ul className="divide-y divide-line">
                  {found.map((w) => (
                    <li key={w.id} className="reveal grid gap-x-6 py-4 md:grid-cols-[170px_minmax(0,1fr)]">
                      <h2 className="font-serif text-xl font-semibold wrap-break-word">{w.word}</h2>
                      <div>
                        <p className="text-[17px]">{w.meaning}</p>
                        {w.bookId === book.id ? (
                          <button
                            className="mt-1 block text-left font-serif text-[17px] leading-relaxed text-muted hover:underline"
                            title="Go to this passage"
                            onClick={() => onOpenWord(w)}
                          >
                            {w.sentence}
                          </button>
                        ) : (
                          <p className="mt-1 font-serif text-[17px] leading-relaxed text-muted">{w.sentence}</p>
                        )}
                        <p className="mt-0.5 flex items-center justify-between text-[15px] text-muted">
                          {w.bookId === book.id
                            ? chapterTitle(w.chapter)
                            : withWords.find((b) => b.id === w.bookId)?.name}
                          <button
                            className="on-hover min-h-9 hover:text-ink hover:underline"
                            onClick={async () => {
                              await db.words.delete(w.id);
                              offerUndo(`Removed “${w.word}” from My Words`, () => db.words.put(w));
                            }}
                          >
                            Remove
                          </button>
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </div>
      {managing && <TagManager bookId={book.id} notes={notes} onClose={() => setManaging(false)} />}
    </div>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="max-w-md py-4 font-sans text-base text-muted">{children}</p>;
}

function Heading({
  action,
  title,
  onAction,
  children,
}: {
  action?: string;
  title?: string;
  onAction?: () => void;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-9 items-end justify-between px-2.5 pt-3 pb-0.5 max-md:items-center max-md:p-0">
      <h2 className="text-[15px] font-semibold text-muted max-md:sr-only">{children}</h2>
      {action && (
        <button
          className="btn-text -mr-2 min-h-7 text-sm max-md:mr-0 max-md:min-h-10 max-md:whitespace-nowrap"
          title={title}
          onClick={onAction}
        >
          {action}
        </button>
      )}
    </div>
  );
}

function Filter({
  on,
  dot,
  label,
  count,
  onClick,
}: {
  on: boolean;
  dot?: ReactNode;
  label: ReactNode;
  count: number;
  onClick: () => void;
}) {
  return (
    <button
      aria-pressed={on}
      className="flex min-h-10 w-full items-center gap-2.5 rounded-lg px-2.5 text-left hover:bg-shell aria-pressed:bg-note aria-pressed:font-semibold aria-pressed:text-leaf-strong max-md:w-auto max-md:shrink-0 max-md:whitespace-nowrap"
      onClick={onClick}
    >
      {dot}
      <span className="min-w-0 flex-1 truncate">{label}</span>
      <span className="font-normal text-muted">{count}</span>
    </button>
  );
}

/** A few choices side by side, of which one is on. */
function Segments<T extends string>({
  label,
  value,
  options,
  styles,
  wide = false,
  onChange,
}: {
  label: string;
  value: T;
  options: Record<T, string>;
  styles?: Record<T, React.CSSProperties>;
  wide?: boolean;
  onChange: (value: T) => void;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={`rounded-[10px] bg-shell p-[3px] ${wide ? "flex" : "inline-flex shrink-0"}`}
    >
      {(Object.keys(options) as T[]).map((id) => (
        <button
          key={id}
          aria-pressed={id === value}
          className={`min-h-9 rounded-lg px-3 font-semibold text-muted hover:text-ink aria-pressed:bg-panel aria-pressed:text-ink aria-pressed:shadow-sm ${wide ? "flex-1 px-1" : ""}`}
          style={styles?.[id]}
          onClick={() => onChange(id)}
        >
          {options[id]}
        </button>
      ))}
    </div>
  );
}

const VIEW_NAMES: Record<BookView, string> = { list: "List", cards: "Cards", compact: "Compact" };
const PAPER_NAMES: Record<Paper, string> = { plain: "Plain", lined: "Lined", dots: "Dots" };
const SIZE_NAMES: Record<NoteSize, string> = { small: "Small", medium: "Medium", large: "Large" };
const FONT_IDS = Object.keys(NOTE_FONTS) as NoteFont[];

/** How the notebook looks and what it shows. */
function Customize() {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const { bookView, paper, noteFont, noteSize, showPassages, showTags, showPlaces } = useSettings();
  return (
    <>
      <button ref={button} type="button" popoverTarget={id} className="btn-soft shrink-0 px-3.5 max-md:px-3">
        <span className="md:hidden">
          <SlidersIcon />
        </span>
        <span className="max-md:sr-only">Customize</span>
      </button>
      <div
        ref={menu}
        id={id}
        popover="auto"
        role="dialog"
        aria-label="Customize your notebook"
        onBeforeToggle={() => {
          const { bottom, left } = button.current!.getBoundingClientRect();
          const el = menu.current!;
          el.style.top = `${bottom + 8}px`;
          el.style.left = `${Math.max(8, Math.min(left, window.innerWidth - 344))}px`;
          el.style.maxHeight = `${window.innerHeight - bottom - 20}px`;
        }}
        className="story-menu fixed inset-auto m-0 w-84 max-w-[calc(100vw-1rem)] space-y-3.5 overflow-y-auto rounded-xl border border-line bg-panel p-4.5 text-ink shadow-xl"
      >
        <h2 className="text-lg font-semibold">Customize your notebook</h2>
        <div className="md:hidden">
          <h3 className="mb-1.5 text-[15px] font-semibold">Layout</h3>
          <Segments
            wide
            label="Layout"
            value={bookView}
            options={VIEW_NAMES}
            onChange={(bookView) => updateSettings({ bookView })}
          />
        </div>
        <div>
          <h3 className="mb-1.5 text-[15px] font-semibold">Paper</h3>
          <Segments
            wide
            label="Paper"
            value={paper}
            options={Object.fromEntries(PAPERS.map((p) => [p, PAPER_NAMES[p]])) as Record<Paper, string>}
            onChange={(paper) => updateSettings({ paper })}
          />
        </div>
        <div>
          <h3 className="mb-1.5 text-[15px] font-semibold">Your notes in</h3>
          <Segments
            wide
            label="Font for your notes"
            value={noteFont}
            options={Object.fromEntries(FONT_IDS.map((f) => [f, NOTE_FONTS[f].name])) as Record<NoteFont, string>}
            styles={
              Object.fromEntries(
                FONT_IDS.map((f) => [f, { fontFamily: NOTE_FONTS[f].family, fontSize: f === "hand" ? 13 : 15 }]),
              ) as Record<NoteFont, React.CSSProperties>
            }
            onChange={(noteFont) => updateSettings({ noteFont })}
          />
        </div>
        <div>
          <h3 className="mb-1.5 text-[15px] font-semibold">Text size</h3>
          <Segments
            wide
            label="Text size"
            value={noteSize}
            options={SIZE_NAMES}
            onChange={(noteSize) => updateSettings({ noteSize })}
          />
        </div>
        <div>
          <h3 className="text-[15px] font-semibold">Show</h3>
          <Switch label="Passages" on={showPassages} onChange={(on) => updateSettings({ showPassages: on })} />
          <Switch label="Tags" on={showTags} onChange={(on) => updateSettings({ showTags: on })} />
          <Switch label="Chapters" on={showPlaces} onChange={(on) => updateSettings({ showPlaces: on })} />
        </div>
      </div>
    </>
  );
}

/** Ways to take the notes that are showing somewhere else. */
function ExportMenu({ notebook }: { notebook: Notebook }) {
  const menu = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const [said, setSaid] = useState("");
  useEffect(() => {
    if (!said) return;
    const timer = setTimeout(() => setSaid(""), 2500);
    return () => clearTimeout(timer);
  }, [said]);
  const name = `${notebook.title.replace(/[^\p{L}\p{N} ._-]+/gu, "").trim() || "Book"} notes`;
  const run = (action: () => void | Promise<void>) => async () => {
    menu.current?.hidePopover();
    try {
      await action();
    } catch (e) {
      console.error("Could not export the notes", e);
      setSaid("That didn’t work. Please try again.");
    }
  };
  const save = (file: Blob, extension: string) => {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(file);
    link.download = `${name}.${extension}`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
  };
  const choices: [string, string, () => void | Promise<void>][] = [
    [
      "Copy",
      "To paste anywhere",
      async () => {
        await navigator.clipboard.writeText(toPlain(notebook));
        setSaid("Copied");
      },
    ],
    ["Word document", "Quotes, notes and chapters", async () => save(await toWord(notebook), "docx")],
    [
      "Markdown",
      "For Obsidian or Notion",
      () => save(new Blob([toMarkdown(notebook)], { type: "text/markdown" }), "md"),
    ],
    ["Print", "Or save as a PDF", () => window.print()],
  ];
  return (
    <span className="flex items-center gap-2">
      <span role="status" className="text-[15px] text-muted">
        {said}
      </span>
      <button ref={button} type="button" popoverTarget="export-notes" className="btn-soft px-3.5 max-md:px-3">
        <span className="md:hidden">
          <ExportIcon />
        </span>
        <span className="max-md:sr-only">Export</span>
      </button>
      <div
        ref={menu}
        id="export-notes"
        popover="auto"
        onBeforeToggle={() => {
          const { bottom, right } = button.current!.getBoundingClientRect();
          menu.current!.style.top = `${bottom + 8}px`;
          menu.current!.style.right = `${Math.max(8, document.documentElement.clientWidth - right)}px`;
        }}
        className="story-menu fixed inset-auto m-0 w-72 rounded-xl border border-line bg-panel p-1.5 text-ink shadow-xl"
      >
        {choices.map(([label, about, action]) => (
          <button
            key={label}
            className="block w-full rounded-lg px-3 py-2 text-left hover:bg-tint"
            onClick={() => void run(action)()}
          >
            <span className="block font-semibold">{label}</span>
            <span className="block text-[15px] text-muted">{about}</span>
          </button>
        ))}
      </div>
    </span>
  );
}
