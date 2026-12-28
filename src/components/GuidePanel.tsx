"use client";

import type { ReactNode } from "react";
import { useConnection } from "@/lib/ai/connection";
import { type GuideEntry, mentions } from "@/lib/guide";
import type { Note, Place } from "@/lib/types";
import type { GuideState } from "@/lib/use-guide";
import { openAiSettings } from "./AiSettings";
import { ConnectAi } from "./ConnectAi";
import { Problem } from "./Problem";

interface Props {
  state: GuideState;
  /** The part of the chapter on screen. */
  page: { chapter: number; start: number; end: number } | null;
  notes: Note[];
  chapterTitle: (chapter: number) => string;
  onOpenPlace: (place: Place) => void;
  onOpenNote: (note: Note) => void;
}

export function GuidePanel({ state, page, notes, chapterTitle, onOpenPlace, onOpenNote }: Props) {
  const { on, guide, parts, error, progress } = state;
  const { characters, places, reveals, story } = guide;
  const ai = useConnection();
  if (on === undefined) return null;
  if (parts.length === 0 && !(on && state.connected)) return <Invitation onStart={() => void state.setOn(true)} />;

  const onPage = ({ chapter, at }: { chapter: number; at: number }) =>
    page !== null && chapter === page.chapter && at > page.start && at <= page.end;
  const fresh = [...characters, ...places].flatMap((entry) =>
    entry.facts.filter(onPage).map((fact) => ({ ...fact, name: entry.name })),
  );
  const revealed = reveals.filter(onPage);
  const behind = progress.done < progress.needed;
  const empty = characters.length + places.length + story.length === 0;
  const gaps = parts.filter((p) => p.skipped && p.chapter <= (story.at(-1)?.chapter ?? -1));

  const entry = (item: GuideEntry) => (
    <Entry
      key={item.id}
      entry={item}
      notes={notes.filter((n) => mentions(n, item, "full"))}
      chapterTitle={chapterTitle}
      onOpenPlace={onOpenPlace}
      onOpenNote={onOpenNote}
    />
  );

  return (
    <div>
      <div role="status">
        {error ? (
          <Problem code={error} onRetry={state.retry} />
        ) : on && !state.connected ? (
          <div className="mb-5 rounded-lg bg-notice px-4 py-3">
            <p>No AI is connected, so the guide won’t add anything new.</p>
            <button className="mt-1 min-h-11 font-semibold hover:underline" onClick={openAiSettings}>
              Connect an AI
            </button>
          </div>
        ) : on && behind ? (
          <div className="mb-5">
            <p className="text-muted">
              {state.updating ? "Improving your guide" : "Catching up to your place"}: {progress.done} of{" "}
              {progress.needed} parts read
            </p>
            <progress
              className="mt-2 h-1.5 w-full appearance-none overflow-hidden rounded-full bg-line [&::-moz-progress-bar]:bg-leaf [&::-webkit-progress-bar]:bg-line [&::-webkit-progress-value]:bg-leaf"
              aria-label={state.updating ? "Improving your guide" : "Catching up to your place"}
              value={progress.done}
              max={progress.needed}
            />
          </div>
        ) : null}
      </div>

      {!on && (
        <div className="mb-5 rounded-lg bg-notice px-4 py-3">
          <p>The guide is off, so it won’t add anything new.</p>
          <button
            className="mt-1 min-h-11 font-semibold text-leaf hover:underline"
            onClick={() => void state.setOn(true)}
          >
            Turn it back on
          </button>
        </div>
      )}

      {on && empty && !behind && !error && (
        <p className="text-muted">Characters, places and events will show here once you’ve read about them.</p>
      )}

      {revealed.map((r) => (
        <section key={r.entryId} className="mb-6 rounded-lg bg-notice px-4 py-3">
          <h2 className="font-semibold">You’ve just found out</h2>
          <p className="mt-1">
            {r.from} and {r.into} are the same.
          </p>
        </section>
      ))}

      {fresh.length > 0 && (
        <Section title="New on this page">
          <ul className="mt-2 space-y-2">
            {fresh.map((fact) => (
              <li key={`${fact.name}${fact.at}${fact.text}`}>
                <span className="font-semibold">{fact.name}</span>
                <span className="block">{fact.text}</span>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {characters.length > 0 && (
        <Section title="Characters">{<ul className="mt-1">{characters.map(entry)}</ul>}</Section>
      )}
      {places.length > 0 && <Section title="Places">{<ul className="mt-1">{places.map(entry)}</ul>}</Section>}

      {story.length > 0 && (
        <Section title="Story so far">
          {[...story].reverse().map((part, i) => (
            <Fold key={part.chapter} open={i === 0} label={chapterTitle(part.chapter)}>
              <p className="pb-3.5">{part.text}</p>
            </Fold>
          ))}
        </Section>
      )}

      {gaps.length > 0 && (
        <p className="mb-5 text-sm text-muted">
          The AI couldn’t read part of{" "}
          {[...new Set(gaps.map((g) => g.chapter))].map((c) => `“${chapterTitle(c)}”`).join(", ")}, so the guide may be
          missing something there.
        </p>
      )}

      <div className="border-t border-line pt-3 text-sm text-muted">
        <p>
          Written by AI, which can make mistakes. It has cost {dollars(state.cost)} for this book so far
          {ai?.id === "gemini" && state.cost > 0 ? ", or nothing if you’re on Gemini’s free plan" : ""}.
        </p>
        {on && (
          <button className="min-h-11 hover:text-ink hover:underline" onClick={() => void state.setOn(false)}>
            Turn off the guide
          </button>
        )}
      </div>
    </div>
  );
}

function Invitation({ onStart }: { onStart: () => void }) {
  const ai = useConnection();
  const pitch = (
    <>
      <h2 className="text-lg font-semibold">Keep track of the story</h2>
      <p className="mt-2">
        An AI can note the characters, places and events in this book as you read. You’ll only see things from pages
        you’ve already read.
      </p>
    </>
  );
  if (!ai) return <ConnectAi>{pitch}</ConnectAi>;
  return (
    <div>
      {pitch}
      <p className="mt-3 text-muted">
        This sends the book’s text to {ai.name}, made by {ai.company}, a few pages at a time. It uses your own key. It
        stays about 20 pages ahead of you, so it doesn’t read a whole book you may not finish.
      </p>
      <button className="btn-main mt-4" onClick={onStart}>
        Start the guide
      </button>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mb-7">
      <h2 className="font-semibold text-leaf">{title}</h2>
      {children}
    </section>
  );
}

function Entry({
  entry,
  notes,
  chapterTitle,
  onOpenPlace,
  onOpenNote,
}: Pick<Props, "chapterTitle" | "onOpenPlace" | "onOpenNote" | "notes"> & { entry: GuideEntry }) {
  return (
    <li>
      <Fold
        label={
          <>
            <span className="font-semibold">{entry.name}</span>
            <span className="line-clamp-1 text-muted group-open:hidden">{entry.facts.at(-1)?.text}</span>
          </>
        }
      >
        <div className="pb-3">
          {entry.alsoKnownAs.length > 0 && (
            <p className="mb-2 text-sm text-muted">
              Also called{" "}
              {entry.alsoKnownAs.map((name) => name.replace(/^(The|An?) /, (word) => word.toLowerCase())).join(", ")}
            </p>
          )}
          <ul>
            {entry.facts.map((fact) => (
              <li key={`${fact.chapter}:${fact.at}:${fact.text}`}>
                <button
                  className="block w-full py-1.5 text-left hover:underline"
                  onClick={() => onOpenPlace({ chapter: fact.chapter, offset: Math.max(0, fact.at - 1) })}
                >
                  {fact.text}
                  <span className="block text-sm text-muted">{chapterTitle(fact.chapter)}</span>
                </button>
              </li>
            ))}
          </ul>
          {notes.length > 0 && (
            <>
              <h3 className="mt-2 text-sm font-semibold">Your notes</h3>
              <ul>
                {notes.map((note) => (
                  <li key={note.id}>
                    <button
                      className="line-clamp-2 w-full py-1.5 text-left hover:underline"
                      onClick={() => onOpenNote(note)}
                    >
                      {note.text || `“${note.quote}”`}
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </Fold>
    </li>
  );
}

function Fold({ label, open, children }: { label: ReactNode; open?: boolean; children: ReactNode }) {
  return (
    <details open={open} className="group border-b border-line">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 py-2.5 hover:underline [&::-webkit-details-marker]:hidden">
        <span className="min-w-0">{label}</span>
        <svg
          width="12"
          height="8"
          viewBox="0 0 12 8"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          className="shrink-0 text-muted group-open:rotate-180"
          aria-hidden
        >
          <path d="M1 1.5l5 5 5-5" />
        </svg>
      </summary>
      {children}
    </details>
  );
}

function dollars(amount: number): string {
  if (amount === 0) return "nothing";
  return amount < 0.01 ? "less than 1¢" : amount < 1 ? `about ${Math.round(amount * 100)}¢` : `$${amount.toFixed(2)}`;
}
