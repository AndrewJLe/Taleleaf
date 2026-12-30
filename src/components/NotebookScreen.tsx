"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { type Color, PLAIN } from "@/lib/colors";
import { db } from "@/lib/db";
import { type Notebook, toMarkdown, toPlain, toWord } from "@/lib/export-notes";
import { fold } from "@/lib/search";
import { useTags } from "@/lib/tags";
import { highlightsOf } from "@/lib/text";
import type { Book, Note, Source, Word } from "@/lib/types";
import { useBackStep } from "@/lib/use-back-step";
import { Backdrop } from "./Backdrop";
import { BackArrow } from "./story/parts";
import { openTagEditor } from "./TagEditor";

interface Props {
  book: Book;
  notes: Note[];
  chapterTitle: (chapter: number) => string;
  onOpenNote: (note: Note, at?: Source) => void;
  onOpenWord: (word: Word) => void;
  onClose: () => void;
}

const colorsOf = (note: Note): Color[] => [...new Set(highlightsOf(note).map((h) => h.color ?? PLAIN))];

/** Every note and saved word of a book on one page, to look through and to take elsewhere. */
export function NotebookScreen({ book, notes, chapterTitle, onOpenNote, onOpenWord, onClose }: Props) {
  const [tab, setTab] = useState<"notes" | "words">("notes");
  const [color, setColor] = useState<Color | "none" | null>(null);
  const [query, setQuery] = useState("");
  const { all, labelOf } = useTags();
  const words = useLiveQuery(() => db.words.where("bookId").equals(book.id).reverse().sortBy("createdAt"), [book.id]);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => root.current?.focus(), []);
  useBackStep(true, false, onClose);

  const wanted = fold(query.trim()).text;
  const has = (...texts: string[]) => !wanted || texts.some((t) => fold(t).text.includes(wanted));
  const shown = notes.filter(
    (n) =>
      (color === null || (color === "none" ? highlightsOf(n).length === 0 : colorsOf(n).includes(color))) &&
      has(n.text, n.about && n.about.kind !== "chapter" ? n.about.name : "", ...highlightsOf(n).map((h) => h.quote)),
  );
  const chapters = [...new Set(shown.map((n) => n.chapter))].map((chapter) => ({
    chapter,
    name: chapterTitle(chapter),
    notes: shown.filter((n) => n.chapter === chapter),
  }));
  const counts = useMemo(() => {
    const all = new Map<Color | "none", number>();
    for (const note of notes) {
      const colors = colorsOf(note);
      for (const c of colors.length > 0 ? colors : (["none"] as const)) all.set(c, (all.get(c) ?? 0) + 1);
    }
    return all;
  }, [notes]);
  const found = (words ?? []).filter((w) => has(w.word, w.meaning, w.sentence));
  const notebook: Notebook = { title: book.title, author: book.author, chapters, labelOf };

  return (
    <div
      ref={root}
      role="dialog"
      aria-modal
      aria-label="Notebook"
      tabIndex={-1}
      className="notebook fixed inset-0 z-30 flex flex-col bg-shell outline-none"
      onKeyDown={(e) => {
        if (e.key === "Escape" && !document.querySelector("dialog[open]")) onClose();
      }}
    >
      <header className="z-10 grid shrink-0 grid-cols-[1fr_auto] items-center border-b border-line bg-panel px-4 md:h-15 md:grid-cols-[1fr_auto_1fr] md:px-6 print:hidden">
        <button className="btn-text inline-flex min-h-11 items-center gap-2.5 justify-self-start" onClick={onClose}>
          <BackArrow />
          Back to the page
        </button>
        <nav
          aria-label="Notebook"
          className="flex self-stretch max-md:col-span-2 max-md:row-start-2 max-md:h-11.5 max-md:*:flex-1"
        >
          {(["notes", "words"] as const).map((id) => (
            <button
              key={id}
              aria-current={id === tab ? "page" : undefined}
              onClick={() => {
                setTab(id);
                setQuery("");
              }}
              className={`relative px-5.5 font-semibold -outline-offset-3 hover:text-leaf ${
                id === tab
                  ? "text-leaf after:absolute after:inset-x-3.5 after:bottom-0 after:h-[3px] after:rounded-t-[3px] after:bg-leaf"
                  : "text-muted"
              }`}
            >
              {id === "notes" ? "Notes" : "Words"}
            </button>
          ))}
        </nav>
        <div className="justify-self-end max-md:py-1">
          {tab === "notes" && notes.length > 0 && <ExportMenu notebook={notebook} />}
        </div>
      </header>

      <div className="relative isolate min-h-0 flex-1 md:px-[clamp(2rem,7.8vw,6.25rem)] md:pt-5.5 md:pb-6.5 print:p-0">
        <div className="absolute inset-0 -z-1 max-md:hidden print:hidden">
          <Backdrop column={860} sheet={false} />
        </div>
        <div className="mx-auto h-full max-w-[1080px] overflow-hidden bg-panel max-md:overflow-y-auto md:grid md:grid-cols-[260px_minmax(0,1fr)] md:rounded-xl md:border md:border-line md:shadow-[0_18px_44px_-22px_rgb(10_30_20/0.45)] print:block print:h-auto print:overflow-visible print:border-0 print:shadow-none">
          <div className="border-line px-4 py-4 max-md:border-b md:overflow-y-auto md:border-r md:py-5 print:hidden">
            <input
              type="search"
              aria-label={tab === "notes" ? "Find a note" : "Find a word"}
              placeholder={tab === "notes" ? "Find a note" : "Find a word"}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="block min-h-11 w-full rounded-lg border border-edge bg-page px-3 placeholder:text-muted placeholder:opacity-100"
            />
            {tab === "notes" && (
              <>
                <ul className="mt-3 flex gap-1 max-md:overflow-x-auto max-md:pb-1 md:flex-col">
                  <Filter on={color === null} label="Everything" count={notes.length} onClick={() => setColor(null)} />
                  {all
                    .filter((t) => counts.has(t.id))
                    .map((t) => (
                      <Filter
                        key={t.id}
                        on={color === t.id}
                        color={t.id}
                        label={t.label}
                        count={counts.get(t.id)!}
                        onClick={() => setColor(t.id)}
                      />
                    ))}
                  {counts.has("none") && (
                    <Filter
                      on={color === "none"}
                      label="No highlight"
                      count={counts.get("none")!}
                      onClick={() => setColor("none")}
                    />
                  )}
                </ul>
                <button className="btn-text mt-1 ml-0.5 min-h-11" onClick={openTagEditor}>
                  Name or add tags
                </button>
              </>
            )}
          </div>

          <div className="px-4.5 pt-3 pb-10 md:overflow-y-auto md:px-9 md:pt-5 print:overflow-visible">
            <h1 className="mb-4 hidden font-serif text-3xl font-semibold print:block">{book.title}</h1>
            {tab === "notes" ? (
              chapters.length === 0 ? (
                <Empty>
                  {notes.length === 0
                    ? "Select words on the page to highlight them or write about them. Everything you keep shows here."
                    : "No notes match that."}
                </Empty>
              ) : (
                chapters.map(({ chapter, name, notes }) => (
                  <section key={chapter} className="mb-8">
                    <h2 className="font-serif text-xl font-semibold">{name}</h2>
                    {notes.map((note) => (
                      <article key={note.id} className="mt-3 break-inside-avoid border-t border-line pt-3.5">
                        {highlightsOf(note).map((h) => (
                          <button
                            key={`${h.chapter}:${h.start}:${h.end}`}
                            className="mb-1.5 block text-left font-serif text-lg leading-[1.65]"
                            title="Go to this passage"
                            onClick={() => onOpenNote(note, h)}
                          >
                            <span data-color={h.color ?? PLAIN} className="marked box-decoration-clone py-0.5">
                              {h.quote}
                            </span>
                          </button>
                        ))}
                        {note.text && <p className="text-[17px] whitespace-pre-wrap wrap-break-word">{note.text}</p>}
                        <div className="mt-1 flex min-h-9 flex-wrap items-center gap-x-3 text-[15px] text-muted">
                          {[...colorsOf(note).map(labelOf), aboutOf(note)].filter(Boolean).join(", ")}
                          <button className="btn-text ml-auto print:hidden" onClick={() => onOpenNote(note)}>
                            Go to page
                          </button>
                        </div>
                      </article>
                    ))}
                  </section>
                ))
              )
            ) : found.length === 0 ? (
              <Empty>
                {words?.length
                  ? "No words match that."
                  : "Words you look up are kept here, with the sentence you met them in."}
              </Empty>
            ) : (
              <ul className="divide-y divide-line">
                {found.map((w) => (
                  <li key={w.id} className="grid gap-x-6 py-4 md:grid-cols-[170px_minmax(0,1fr)]">
                    <h2 className="font-serif text-xl font-semibold wrap-break-word">{w.word}</h2>
                    <div>
                      <p className="text-[17px]">{w.meaning}</p>
                      <button
                        className="mt-1 block text-left font-serif text-[17px] leading-relaxed text-muted hover:underline"
                        title="Go to this passage"
                        onClick={() => onOpenWord(w)}
                      >
                        {w.sentence}
                      </button>
                      <p className="mt-0.5 flex items-center justify-between text-[15px] text-muted">
                        {chapterTitle(w.chapter)}
                        <button
                          className="min-h-9 hover:text-ink hover:underline"
                          onClick={() => void db.words.delete(w.id)}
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
        </div>
      </div>
    </div>
  );
}

const aboutOf = ({ about }: Note) => (about && about.kind !== "chapter" ? about.name : "");

const Empty = ({ children }: { children: ReactNode }) => <p className="max-w-md py-4 text-muted">{children}</p>;

function Filter({
  on,
  color,
  label,
  count,
  onClick,
}: {
  on: boolean;
  color?: Color;
  label: string;
  count: number;
  onClick: () => void;
}) {
  return (
    <li className="shrink-0">
      <button
        aria-pressed={on}
        className={`flex min-h-11 w-full items-center gap-2.5 rounded-lg px-2.5 text-left hover:bg-shell ${on ? "bg-shell font-semibold" : ""}`}
        onClick={onClick}
      >
        <span
          data-color={color}
          aria-hidden
          className={`size-4.5 shrink-0 rounded-full border-2 ${color ? "mark-dot" : "border-edge"}`}
        />
        <span className="min-w-0 flex-1 truncate">{label}</span>
        <span className="font-normal text-muted">{count}</span>
      </button>
    </li>
  );
}

/** Ways to take the notes that are showing somewhere else. */
function ExportMenu({ notebook }: { notebook: Notebook }) {
  const menu = useRef<HTMLDivElement>(null);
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
    <span className="flex items-center gap-3">
      <span role="status" className="text-[15px] text-muted">
        {said}
      </span>
      <button type="button" popoverTarget="export-notes" className="btn-soft">
        Export
      </button>
      <div
        ref={menu}
        id="export-notes"
        popover="auto"
        className="fixed inset-auto top-16 right-4 m-0 w-72 rounded-xl border border-line bg-panel p-1.5 text-ink shadow-xl md:right-6"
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
