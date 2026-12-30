"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";
import { useConnection } from "@/lib/ai/connection";
import { define, type Definition } from "@/lib/dictionary";
import type { Guide, GuideEntry } from "@/lib/guide";
import { isNamed } from "@/lib/guide";
import { initial, roleOf } from "@/lib/story";
import type { Subject } from "@/lib/types";
import { wordsIn } from "@/lib/words";
import { Mark } from "./story/parts";

/** What opens under the menu: a note, a word's meaning, or whose notes to add it to. */
export type Drawer = "note" | "define" | "assign";

/** Half-written notes, so that turning the page doesn't lose one. */
const drafts = new Map<string, string>();

/** A box to write a note in. */
export function NoteDrawer({
  id,
  saved,
  onChange,
  onSave,
  onCancel,
}: {
  /** What the note is on, to find it again if it's left half-written. */
  id: string;
  saved: string;
  /** Says whether there's anything that would be lost. */
  onChange: (unsaved: boolean) => void;
  onSave: (text: string) => void;
  onCancel: () => void;
}) {
  const [text, setText] = useState(drafts.get(id) ?? saved);
  const box = useRef<HTMLTextAreaElement>(null);
  const tell = useRef(onChange);
  useEffect(() => {
    tell.current = onChange;
  });
  useEffect(() => {
    const el = box.current!;
    el.focus({ preventScroll: true });
    el.setSelectionRange(el.value.length, el.value.length);
    tell.current(el.value !== saved);
  }, [saved]);
  const done = (then: () => void) => {
    drafts.delete(id);
    then();
  };
  const ready = text.trim() !== saved.trim();
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (ready) done(() => onSave(text.trim()));
      }}
    >
      <textarea
        ref={box}
        aria-label="Your note"
        placeholder="Your note"
        rows={3}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          drafts.set(id, e.target.value);
          onChange(e.target.value !== saved);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) e.currentTarget.form?.requestSubmit();
          // The menu closes itself, and this is what says that the words aren't wanted.
          if (e.key === "Escape") drafts.delete(id);
        }}
        className={`block w-full resize-y rounded-lg px-3.5 py-2.5 ${FIELD}`}
      />
      <div className="mt-2.5 flex gap-2">
        <button className="btn-main min-h-10.5 px-4" disabled={!ready}>
          Save note
        </button>
        <button type="button" className="btn-plain min-h-10.5 px-4" onClick={() => done(onCancel)}>
          Cancel
        </button>
      </div>
    </form>
  );
}

const FIELD =
  "border border-edge bg-page placeholder:text-muted placeholder:opacity-100 focus-visible:border-leaf focus-visible:outline-1 focus-visible:outline-offset-0 focus-visible:outline-leaf";
const LINK = "min-h-9 font-semibold text-leaf hover:underline";

/** What a word means. */
export function DefineDrawer({
  word,
  onAsk,
  onFound,
}: {
  word: string;
  onAsk: () => void;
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
    </div>
  );
}

/** Someone or somewhere in the story, in short. A surname can belong to several, so then it asks which. */
export function WhoDrawer({
  entries,
  chapterLabel,
  onOpen,
}: {
  entries: GuideEntry[];
  chapterLabel: (chapter: number) => string;
  onOpen: (entry: GuideEntry) => void;
}) {
  const [picked, setPicked] = useState<string | null>(null);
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
  const latest = entry.facts.at(-1)?.text;
  const first = Math.min(...entry.names.map((n) => n.chapter), ...entry.facts.map((f) => f.chapter));
  return (
    <>
      <div className="flex items-center gap-3.5">
        <Face entry={entry} medium />
        <div className="min-w-0 flex-1">
          <h3 className="font-serif text-xl leading-snug font-semibold">{entry.name}</h3>
          {entry.role && <p className="line-clamp-2 text-muted">{entry.role}</p>}
        </div>
      </div>
      {latest && latest !== entry.role && (
        <p className="mt-3 line-clamp-4 font-serif text-[17px] leading-normal">{latest}</p>
      )}
      <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3">
        <span className="text-[15px] text-muted">First came up in {chapterLabel(first)}</span>
        <button className="btn-main min-h-10.5 px-4" onClick={() => onOpen(entry)}>
          Open profile
        </button>
      </div>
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
    e.names.some((n) => {
      const words = [...wordsIn(n.text)];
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
        className={`block min-h-11 w-full rounded-lg px-3.5 ${FIELD}`}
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
          chosen={about?.kind === entry.kind && entry.names.some((n) => n.text === about.name)}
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
      <Face entry={entry} />
      <span className="shrink-0 truncate font-serif text-[17px] font-semibold max-sm:shrink">{entry.name}</span>
      <span className="min-w-0 flex-1 truncate text-right text-[15px] text-muted">{chosen ? "Added" : aside}</span>
    </button>
  );
}

function Face({ entry, medium }: { entry: GuideEntry; medium?: boolean }) {
  return (
    <Mark
      letter={initial(entry)}
      shape={entry.kind === "character" ? "person" : "place"}
      state={entry.died !== undefined ? "died" : isNamed(entry) ? null : "unknown"}
      size={medium ? "medium" : "small"}
    />
  );
}
