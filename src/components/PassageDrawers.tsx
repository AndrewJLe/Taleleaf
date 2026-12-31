"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";
import { useConnection } from "@/lib/ai/connection";
import { define, type Definition } from "@/lib/dictionary";
import { draftOf, useDrafts } from "@/lib/drafts";
import type { Card } from "@/lib/headlines";
import type { Guide, GuideEntry } from "@/lib/guide";
import { savedName } from "@/lib/guide";
import { roleOf } from "@/lib/story";
import type { Subject } from "@/lib/types";
import { wordsIn } from "@/lib/words";
import { CardForm } from "./CardForm";
import { PencilIcon, TickIcon } from "./icons";
import { Leaf } from "./Leaf";
import { TagChooser, TagRow } from "./Tags";

/** What opens under the menu: a note, tags, a word's meaning, whose notes to add it to, or who someone is. */
export type Drawer = "note" | "tag" | "define" | "assign" | "who";

const LINK = "min-h-9 font-semibold text-leaf hover:underline";

/** What a word means. */
export function DefineDrawer({
  word,
  onAsk,
  onFound,
  onWords,
}: {
  word: string;
  onAsk: () => void;
  /** Opens the words that have been kept. */
  onWords: () => void;
  /** Told what it means, so that it can be kept. */
  onFound?: (definition: Definition) => void;
}) {
  // Only an AI can say what it means in the story.
  const connected = useConnection() !== null;
  const [answer, setAnswer] = useState<Definition | "none" | "failed" | null>(null);
  const [tries, setTries] = useState(0);
  const tell = useRef(onFound);
  useEffect(() => {
    tell.current = onFound;
  });
  useEffect(() => {
    let live = true;
    define(word).then(
      (found) => {
        if (!live) return;
        setAnswer(found ?? "none");
        if (found) tell.current?.(found);
      },
      (e) => {
        console.error("Could not look up a word", e);
        if (live) setAnswer("failed");
      },
    );
    return () => {
      live = false;
    };
  }, [word, tries]);

  const ask = connected && (
    <button className={LINK} onClick={onAsk}>
      Ask what it means here
    </button>
  );
  if (answer === null) {
    return (
      <p role="status" className="text-muted">
        Looking up “{word}”…
      </p>
    );
  }
  if (answer === "failed") {
    return (
      <div role="status">
        <p>The dictionary couldn’t be reached. Check your connection, then try again.</p>
        <button
          className={LINK}
          onClick={() => {
            setAnswer(null);
            setTries(tries + 1);
          }}
        >
          Try again
        </button>
      </div>
    );
  }
  if (answer === "none") {
    return (
      <div role="status">
        <p>The dictionary doesn’t have “{word}”.</p>
        <div className="mt-1">{ask}</div>
      </div>
    );
  }
  return (
    <div role="status">
      <h3 className="font-serif text-[21px] leading-tight font-semibold wrap-break-word">{answer.word}</h3>
      {answer.form && (
        <p className="mt-0.5 text-muted">
          {answer.form.how} <span className="font-semibold text-ink">{answer.form.of}</span>
        </p>
      )}
      {answer.senses.map(({ part, meanings }, i) => (
        <div key={i} className="mt-2">
          <p className="text-muted italic">{part}</p>
          <ol className="mt-0.5 space-y-1 font-serif text-[17px] leading-normal">
            {meanings.map((meaning, i) => (
              <li key={i} className={meanings.length > 1 ? "ml-5 list-decimal" : ""}>
                <span className="line-clamp-4">{meaning}</span>
              </li>
            ))}
          </ol>
        </div>
      ))}
      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-x-4">
        <a
          href={answer.page}
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-8 items-center text-[15px] text-muted hover:text-ink hover:underline"
        >
          From Wiktionary
        </a>
        {ask}
      </div>
      <div className="-mx-4.5 mt-3 -mb-4 flex items-center justify-between gap-3 border-t border-line bg-shell px-4.5 py-2.5">
        <span className="inline-flex items-center gap-2">
          <TickIcon />
          Saved to My Words
        </span>
        <button className="btn-plain min-h-10 px-4" onClick={onWords}>
          Open My Words
        </button>
      </div>
    </div>
  );
}

/** A passage's tags, and the book's others to add. Each is put on as soon as it's picked. */
export function TagDrawer({
  bookId,
  has = [],
  counts,
  onTag,
  onUntag,
}: {
  bookId: string;
  has?: string[];
  counts: (id: string) => number;
  onTag: (id: string) => void;
  onUntag: (id: string) => void;
}) {
  return (
    <>
      <TagRow bookId={bookId} ids={has} onDrop={onUntag} className="mb-3" />
      <TagChooser bookId={bookId} has={has} counts={counts} onPick={onTag} />
    </>
  );
}

/** Someone or somewhere in the story, in short. A surname can belong to several, so then it asks which. */
export function WhoDrawer({
  bookId,
  entries,
  start = null,
  chapterLabel,
  lastSeen,
  onOpen,
  onFirst,
  onEdit,
  onSave,
  onUnsaved,
}: {
  bookId: string;
  entries: GuideEntry[];
  /** Who to open with, whose card is then being changed. */
  start?: string | null;
  chapterLabel: (chapter: number) => string;
  /** Where someone was last seen, if that's known. */
  lastSeen?: (entry: GuideEntry) => string | null;
  onOpen: (entry: GuideEntry) => void;
  /** Goes to where they're first named. */
  onFirst: (entry: GuideEntry) => void;
  /** Takes over changing the card, for when the words have to stay selected. */
  onEdit?: (entry: GuideEntry) => void;
  onSave?: (entry: GuideEntry, card: Card) => void;
  onUnsaved?: (unsaved: boolean) => void;
}) {
  const [picked, setPicked] = useState<string | null>(start);
  const [editing, setEditing] = useState(start !== null);
  const drafts = useDrafts();
  const entry = entries.length === 1 ? entries[0] : entries.find((e) => e.id === picked);
  if (!entry) {
    return (
      <>
        <p className="mb-1 text-[15px] text-muted">Who do you mean?</p>
        {entries.map((e) => (
          <Option key={e.id} entry={e} aside={roleOf(e)} onClick={() => setPicked(e.id)} />
        ))}
      </>
    );
  }
  const half = draftOf.line(bookId, "card", entry.kind, savedName(entry)) in drafts;
  if (editing) {
    return (
      <CardForm
        bookId={bookId}
        entry={entry}
        onSave={(card) => onSave?.(entry, card)}
        onClose={() => setEditing(false)}
        onUnsaved={onUnsaved}
      />
    );
  }
  const first = Math.min(...entry.names.map((n) => n.chapter));
  const kind = entry.kind === "character" ? "Character" : "Place";
  const seen = lastSeen?.(entry);
  const edit = () => (onEdit ? onEdit(entry) : setEditing(true));
  return (
    <>
      <div className="-mt-1 mb-2 flex items-center justify-between">
        <p className="text-[15px] font-semibold text-muted">{kind}</p>
        <button className="btn-text -mr-2 inline-flex items-center gap-1.5 text-[15px]" onClick={edit}>
          <PencilIcon size={14} />
          {half ? "Continue editing" : "Edit"}
        </button>
      </div>
      <button
        title="Change this card"
        className="-mx-2 flex w-[calc(100%+1rem)] items-start gap-3.5 rounded-xl p-2 text-left hover:bg-shell"
        onClick={edit}
      >
        <Leaf entry={entry} size="medium" />
        <span className="min-w-0 flex-1">
          <span className="block font-serif text-xl leading-snug font-semibold wrap-break-word">{entry.name}</span>
          {roleOf(entry) && <span className="line-clamp-2 text-[17px] text-muted">{roleOf(entry)}</span>}
        </span>
      </button>
      {seen && (
        <p className="mt-1.5">
          <span className="text-muted">Last seen:</span> {seen}
        </p>
      )}
      <button className="btn-main mt-3.5 min-h-10.5 w-full px-4" onClick={() => onOpen(entry)}>
        Open profile
      </button>
      <p className="-mx-4.5 mt-4 -mb-4 border-t border-line bg-shell px-4.5 py-2 text-[15px] text-muted">
        First mentioned in{" "}
        <button
          className="min-h-9 font-semibold text-leaf underline underline-offset-3"
          title="Go to where they’re first named"
          onClick={() => onFirst(entry)}
        >
          {chapterLabel(first)}
        </button>
      </p>
    </>
  );
}

const SHOWN = 4;

/** Whose notes a passage goes with. */
export function AssignDrawer({
  guide,
  here,
  about,
  onPick,
}: {
  guide: Guide;
  /** Who and what the page names. */
  here: GuideEntry[];
  /** Whose notes it's in already. */
  about?: Subject;
  onPick: (entry: GuideEntry) => void;
}) {
  const [query, setQuery] = useState("");
  const box = useRef<HTMLInputElement>(null);
  // On a phone the keyboard would cover the names.
  useEffect(() => {
    if (!window.matchMedia("(pointer: coarse)").matches) box.current?.focus({ preventScroll: true });
  }, []);
  const all = [...guide.characters, ...guide.places];
  if (all.length === 0) {
    return <p>There are no characters or places yet. Your guide adds them as you read.</p>;
  }
  const wanted = [...wordsIn(query)];
  const matches = all.filter((e) =>
    [e.name, ...e.names.map((n) => n.text)].some((name) => {
      const words = [...wordsIn(name)];
      return wanted.every((w) => words.some((word) => word.startsWith(w)));
    }),
  );
  const shown = wanted.length > 0 ? matches : here.length > 0 ? here : all;
  return (
    <>
      <input
        ref={box}
        type="search"
        aria-label="Find a character or place"
        placeholder="Find a character or place"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && wanted.length > 0 && matches[0]) onPick(matches[0]);
        }}
        className="field block min-h-11 w-full px-3.5"
      />
      <p role="status" className="mt-3 mb-0.5 text-[15px] text-muted">
        {wanted.length > 0
          ? matches.length > 0
            ? "Found"
            : "Nobody and nowhere by that name so far"
          : here.length > 0
            ? "On this page"
            : "In the story so far"}
      </p>
      {shown.slice(0, SHOWN).map((entry) => (
        <Option
          key={entry.id}
          entry={entry}
          aside={entry.kind === "character" ? "Character" : "Place"}
          chosen={
            about?.kind === entry.kind && [savedName(entry), ...entry.names.map((n) => n.text)].includes(about.name)
          }
          onClick={() => onPick(entry)}
        />
      ))}
    </>
  );
}

function Option({
  entry,
  aside,
  chosen = false,
  onClick,
}: {
  entry: GuideEntry;
  aside: ReactNode;
  chosen?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      aria-pressed={chosen}
      className="-mx-2 flex min-h-12 w-[calc(100%+1rem)] items-center gap-3 rounded-lg px-2 py-1 text-left hover:bg-shell"
      onClick={onClick}
    >
      <Leaf entry={entry} />
      <span className="shrink-0 truncate font-serif text-[17px] font-semibold max-sm:shrink">{entry.name}</span>
      <span className="min-w-0 flex-1 truncate text-right text-[15px] text-muted">{chosen ? "Added" : aside}</span>
    </button>
  );
}
