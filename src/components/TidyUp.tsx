"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { type ReactNode, useState } from "react";
import { nameCheck } from "@/lib/ask";
import { askAi } from "@/lib/ai/ask-ai";
import { useConnection } from "@/lib/ai/connection";
import { AiError, type AiErrorCode } from "@/lib/ai/providers";
import { TIDY } from "@/lib/prompts/tidy";
import { db } from "@/lib/db";
import { problemWith } from "@/lib/storage";
import type { Guide } from "@/lib/guide";
import { reached } from "@/lib/marker";
import {
  allHighlights,
  apply,
  type Change,
  type Keep,
  keyOf,
  prepareTidy,
  readNotes,
  stillFits,
  toSuggestions,
} from "@/lib/tidy";
import type { Book, Chapter, Note, Place, Suggestion } from "@/lib/types";
import { wordsOf } from "@/lib/text";
import { openAiSettings } from "./AiSettings";
import { KeepHighlights } from "./KeepHighlights";
import { Problem } from "./Problem";
import { Quote } from "./Quote";
import { RANK, SpringSays } from "./Spring";

export interface TidyUpProps {
  book: Book;
  chapters: Chapter[];
  marker: Place;
  guide: Guide;
  notes: Note[];
  chapterTitle: (chapter: number) => string;
  onOpenPlace: (place: Place & { end?: number }) => void;
  /** Runs a change, and says so if it couldn't be stored. */
  save: (change: () => Promise<unknown>) => Promise<boolean>;
  /** Offers to undo a change that was just made. */
  onDone: (change: Change) => void;
}

const WORDS = {
  combine: { title: "Combine these notes?", yes: "Combine" },
  link: { title: "Link these notes?", yes: "Link" },
  fill: { title: "Add this to your note?", yes: "Add" },
};

/** Suggests ways to combine, link and fill in notes, for the reader to accept or refuse. */
export function TidyUp(props: TidyUpProps) {
  const { book, chapters, marker, guide, notes, chapterTitle, onOpenPlace, save, onDone } = props;
  const ai = useConnection();
  const [state, setState] = useState<"idle" | "working" | AiErrorCode | "full">("idle");
  // Undefined while loading, and null if these notes have never been tidied.
  const tidy = useLiveQuery(async () => (await db.tidy.get(book.id)) ?? null, [book.id]);

  const hasRead = (place: Place) => reached(marker, place, book.chapterLengths);
  const usable = readNotes(notes, hasRead);
  const worded = usable.filter((n) => n.text).length;
  const suggestions = (tidy?.suggestions ?? []).filter((s) => stillFits(s, notes, hasRead));
  // One note can still be filled in, if the guide has something to add.
  const canTidy = worded > 0 && (usable.length > 1 || guide.characters.length > 0);
  if (tidy === undefined || (!canTidy && suggestions.length === 0)) return null;

  async function run() {
    setState("working");
    try {
      const prepared = prepareTidy(usable, guide, chapters, marker, chapterTitle);
      const { answer } = await askAi(TIDY, prepared.request);
      if (!answer) throw new AiError("failed");
      const own = usable.map(wordsOf).join("\n");
      const found = toSuggestions(answer, prepared, nameCheck(chapters, marker, own));
      await db.transaction("rw", db.books, db.tidy, async () => {
        if (!(await db.books.get(book.id))) return;
        const refused = (await db.tidy.get(book.id))?.refused ?? [];
        const fresh = found.filter((s) => !refused.includes(keyOf(s)));
        await db.tidy.put({ bookId: book.id, suggestions: fresh, refused, left: prepared.left, found: fresh.length });
      });
      setState("idle");
    } catch (error) {
      console.error("Could not tidy the notes", error);
      setState(problemWith(error));
    }
  }

  /** Takes a suggestion off the list, and remembers it if it was refused. */
  async function clear(s: Suggestion, refused: boolean) {
    const key = keyOf(s);
    await db.tidy
      .where("bookId")
      .equals(book.id)
      .modify((record) => {
        record.suggestions = record.suggestions.filter((other) => keyOf(other) !== key);
        if (refused) record.refused.push(key);
      });
  }

  async function accept(s: Suggestion, keep: Keep) {
    await save(async () => {
      onDone(await apply(s, keep));
      await clear(s, false);
    });
  }

  return (
    <section aria-label="Tidy up" className="mt-5 border-t border-line pt-4">
      <SpringSays
        rank={RANK.needed}
        mood={
          state === "working" ? "writing" : state !== "idle" ? "sorry" : suggestions.length > 0 ? "pointing" : "idle"
        }
        className="items-start"
      >
        <h3 className="font-semibold">Tidy up your notes</h3>
        <div role="status">
          {state !== "idle" && state !== "working" && (
            <div className="mt-3">
              <Problem code={state} onRetry={() => void run()} />
            </div>
          )}
          {state === "idle" && (
            <p className="mt-1 text-sm text-muted">
              {suggestions.length > 0
                ? `${suggestions.length === 1 ? "1 suggestion" : `${suggestions.length} suggestions`}. Your notes only change if you say so.`
                : tidy === null
                  ? `${ai?.name ?? "An AI"} can suggest notes to combine, link or fill in. This sends it your notes and highlights, the scenes they’re about, and what your guide knows. Your notes only change if you say so.`
                  : tidy.found === 0
                    ? "There was nothing new to combine, link or fill in. Try again once you’ve written more."
                    : "That’s every suggestion dealt with. You can check again once you’ve written more."}
            </p>
          )}
          {state === "working" && (
            <p className="mt-1 text-sm text-muted">Looking for notes to combine, link or fill in…</p>
          )}
        </div>
      </SpringSays>
      {(state === "working" || (state === "idle" && suggestions.length === 0)) && (
        <button
          className="btn-plain mt-3"
          disabled={state === "working"}
          onClick={() => (ai ? void run() : openAiSettings())}
        >
          {state === "working" ? "Finding suggestions…" : ai ? "Find suggestions" : "Connect an AI"}
        </button>
      )}

      {state !== "working" && (
        <ul>
          {suggestions.map((s) => (
            <Card
              key={keyOf(s)}
              suggestion={s}
              notes={notes}
              chapterTitle={chapterTitle}
              onOpenPlace={onOpenPlace}
              onYes={(keep) => void accept(s, keep)}
              onNo={() => void save(() => clear(s, true))}
            />
          ))}
        </ul>
      )}
      {tidy !== null && tidy.left > 0 && (
        <p className="mt-3 text-sm text-muted">
          There were too many notes to read at once, so the oldest {tidy.left} were left out.
        </p>
      )}
    </section>
  );
}

function Card({
  suggestion: s,
  notes,
  chapterTitle,
  onOpenPlace,
  onYes,
  onNo,
}: Pick<TidyUpProps, "notes" | "chapterTitle" | "onOpenPlace"> & {
  suggestion: Suggestion;
  onYes: (keep: Keep) => void;
  onNo: () => void;
}) {
  const [keep, setKeep] = useState<Keep>("all");
  const textOf = (id: string) => notes.find((n) => n.id === id)?.text ?? "";
  const ids = s.kind === "combine" ? s.notes.map((n) => n.id) : [];
  const picked = notes.filter((n) => ids.includes(n.id));
  const highlights = allHighlights(picked);
  // Highlights without a note are never removed by a suggestion, so there's nothing to choose.
  const bare = picked.some((n) => !n.text);

  return (
    <li className="mt-3 rounded-lg border border-line p-4">
      <h4 className="font-semibold">{WORDS[s.kind].title}</h4>
      {s.kind === "combine" && (
        <>
          {picked.map((n) => (
            <Words key={n.id} quiet>
              {n.text || <Quote text={n.quote} />}
            </Words>
          ))}
          <p className="mt-3 text-sm font-semibold">Combined</p>
          <Words>{s.text}</Words>
          {highlights.length > 1 && (
            <div className="mt-3">
              {bare ? (
                <p className="text-sm text-muted">All {highlights.length} highlights stay on the page.</p>
              ) : (
                <KeepHighlights passages={highlights} value={keep} onChange={setKeep} />
              )}
            </div>
          )}
        </>
      )}
      {s.kind === "link" && (
        <>
          {s.notes.map((id) => (
            <Words key={id} quiet>
              {textOf(id)}
            </Words>
          ))}
          <p className="mt-3">{s.why}</p>
        </>
      )}
      {s.kind === "fill" && (
        <>
          <Words quiet>{textOf(s.note)}</Words>
          <p className="mt-3 text-sm font-semibold">Add</p>
          <Words>{s.text}</Words>
          <button
            className="mt-1 min-h-8 text-left text-sm text-muted hover:text-ink hover:underline"
            onClick={() => onOpenPlace(s.source)}
          >
            From “{chapterTitle(s.source.chapter)}”
          </button>
        </>
      )}
      {s.kind !== "fill" && !!s.proof?.length && (
        <>
          <p className="mt-3 text-sm font-semibold">From the book</p>
          {s.proof.map((line) => (
            <button
              key={`${line.chapter}:${line.start}`}
              className="block w-full py-1 text-left font-serif hover:underline"
              onClick={() => onOpenPlace({ chapter: line.chapter, offset: line.start, end: line.end })}
            >
              “{line.quote.replace(/^[“"]|[”"]$/g, "")}”
            </button>
          ))}
        </>
      )}
      <div className="mt-3 flex gap-2">
        <button className="btn-main px-4" onClick={() => onYes(keep)}>
          {WORDS[s.kind].yes}
        </button>
        <button className="btn-plain px-4" onClick={() => onNo()}>
          No thanks
        </button>
      </div>
    </li>
  );
}

function Words({ quiet, children }: { quiet?: boolean; children: ReactNode }) {
  return (
    <p
      className={`mt-1.5 whitespace-pre-wrap wrap-break-word ${quiet ? "border-l-2 border-line pl-3 text-muted" : ""}`}
    >
      {children}
    </p>
  );
}
