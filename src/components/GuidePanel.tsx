"use client";

import { Fragment, type ReactNode, useLayoutEffect, useRef, useState } from "react";
import { useConnection } from "@/lib/ai/connection";
import { type GuideEntry, mentions } from "@/lib/guide";
import type { Note, Place, Stamped } from "@/lib/types";
import type { GuideState } from "@/lib/use-guide";
import { openAiSettings } from "./AiSettings";
import { ConnectAi } from "./ConnectAi";
import { dollars, GuideOffer } from "./GuideOffer";
import { Problem } from "./Problem";
import type { StoryTab } from "./story/parts";
import { Learned, writingTime } from "./Typed";

interface Props {
  state: GuideState;
  /** The part of the chapter on screen. */
  page: { chapter: number; start: number; end: number } | null;
  notes: Note[];
  chapterTitle: (chapter: number) => string;
  onOpenPlace: (place: Place) => void;
  onOpenNote: (note: Note) => void;
  /** Points out the words behind a fact, while it's being looked at. */
  onTrace: (fact: Fact | null) => void;
  /** The same, when it's chosen, which on a phone means showing the page again. */
  onShowTrace: (fact: Fact) => void;
  /** Opens the full pages about people, places and the story. */
  onOpenStory: (tab: StoryTab, id?: string) => void;
}

type Fact = Stamped & { chapter: number };
/** What's new, and how long each waits to be written, so that they follow one another. */
type News = Map<string, number>;

const keyOf = (fact: Fact) => `${fact.chapter}:${fact.at}:${fact.text}`;
const NO_NEWS: News = new Map();

/**
 * What the reader has just learned. Something is only new until its page is left,
 * and not at all if it was known when the book was opened.
 */
function useNews(facts: Fact[], opened: Place | null, onPage: (fact: Fact) => boolean): News {
  const known = useRef<Set<string> | null>(null);
  const [news, setNews] = useState(NO_NEWS);
  // Before anything is drawn, so that nothing shows up and is then written again.
  useLayoutEffect(() => {
    if (!opened) return;
    known.current ??= new Set(
      facts
        .filter((f) => f.chapter < opened.chapter || (f.chapter === opened.chapter && f.at <= opened.offset))
        .map(keyOf),
    );
    const here = new Set(facts.filter(onPage).map(keyOf));
    const fresh = facts.filter((f) => !known.current!.has(keyOf(f))).sort((a, b) => a.at - b.at);
    fresh.forEach((f) => known.current!.add(keyOf(f)));
    const kept = [...news].filter(([key]) => here.has(key));
    const added = fresh.filter((f) => here.has(keyOf(f)));
    if (added.length === 0 && kept.length === news.size) return;
    let after = 200;
    const next: News = new Map(kept);
    for (const fact of added) {
      next.set(keyOf(fact), after);
      after += writingTime(fact.text) + 180;
    }
    setNews(next);
  });
  return news;
}

export function GuidePanel(props: Props) {
  const { state, page, notes, chapterTitle, onOpenPlace, onOpenNote, onTrace, onShowTrace, onOpenStory } = props;
  const { on, guide, parts, error, progress, readyMade, catchingUp } = state;
  const { characters, places, reveals, story } = guide;
  const ai = useConnection();
  const panel = useRef<HTMLDivElement>(null);
  const onPage = ({ chapter, at }: { chapter: number; at: number }) =>
    page !== null && chapter === page.chapter && at > page.start && at <= page.end;
  const facts = [
    ...[...characters, ...places].flatMap((entry) => entry.facts.map((fact) => ({ ...fact, name: entry.name }))),
    ...story.flatMap(({ chapter, pieces }) => pieces.map((piece) => ({ ...piece, chapter, name: null }))),
  ];
  const news = useNews(facts, state.opened, onPage);
  if (on === undefined) return null;
  if (parts.length === 0 && !catchingUp && !error) return <Invitation state={state} />;

  const fresh = facts.filter((fact) => fact.name !== null && onPage(fact)).sort((a, b) => a.at - b.at);
  const foldAll = (open: boolean) => {
    for (const fold of panel.current!.querySelectorAll("details")) fold.open = open;
  };
  const revealed = reveals.filter(onPage);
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
      news={news}
      onTrace={(fact) => onTrace(fact && onPage(fact) ? fact : null)}
      onMore={() => onOpenStory(item.kind === "character" ? "people" : "places", item.id)}
    />
  );

  return (
    <div ref={panel}>
      {!empty && (
        <div className="-mt-1.5 mb-1 flex justify-end gap-4 text-sm text-muted">
          <button className="min-h-9 hover:text-ink hover:underline" onClick={() => foldAll(true)}>
            Expand all
          </button>
          <button className="min-h-9 hover:text-ink hover:underline" onClick={() => foldAll(false)}>
            Collapse all
          </button>
        </div>
      )}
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
        ) : catchingUp ? (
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

      <GuideOffer state={state} chapterTitle={chapterTitle} />

      {!on && !readyMade && (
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

      {(on || readyMade) && empty && !catchingUp && !state.ended && !error && (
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
          <ul className="mt-1.5 space-y-1.5">
            {fresh.map((fact) => {
              const after = news.get(keyOf(fact));
              return (
                <li key={`${fact.name}${fact.at}${fact.text}`}>
                  <button
                    className="-mx-3 block w-[calc(100%+1.5rem)] rounded-lg px-3 py-2 text-left hover:bg-shell focus-visible:bg-shell"
                    onPointerEnter={(e) => e.pointerType === "mouse" && onTrace(fact)}
                    onPointerLeave={(e) => e.pointerType === "mouse" && onTrace(null)}
                    onFocus={(e) => e.currentTarget.matches(":focus-visible") && onTrace(fact)}
                    onBlur={() => onTrace(null)}
                    onClick={() => onShowTrace(fact)}
                  >
                    <span
                      className={`block font-semibold ${after === undefined ? "" : "guide-name"}`}
                      style={{ animationDelay: `${after ?? 0}ms` }}
                    >
                      {fact.name}
                    </span>
                    <Learned text={fact.text} lit={after !== undefined} after={after} />
                  </button>
                </li>
              );
            })}
          </ul>
        </Section>
      )}

      {characters.length > 0 && (
        <Section title="Characters" more="See everyone" onMore={() => onOpenStory("people")}>
          <ul className="mt-1">{characters.map(entry)}</ul>
        </Section>
      )}
      {places.length > 0 && (
        <Section title="Places" more="See all places" onMore={() => onOpenStory("places")}>
          <ul className="mt-1">{places.map(entry)}</ul>
        </Section>
      )}

      {story.length > 0 && (
        <Section title="Story so far" more="See every chapter" onMore={() => onOpenStory("story")}>
          {[...story].reverse().map((part, i) => (
            <Fold key={part.chapter} open={i === 0} label={chapterTitle(part.chapter)}>
              <p className="pb-3.5">
                {part.pieces.map((piece, i) => {
                  const after = news.get(keyOf({ ...piece, chapter: part.chapter }));
                  return (
                    <Fragment key={piece.at}>
                      {i > 0 && " "}
                      <Learned text={piece.text} lit={after !== undefined} after={after} />
                    </Fragment>
                  );
                })}
              </p>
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
          {readyMade ? (
            "This guide came with the sample book. For your own books, an AI you connect writes one as you read."
          ) : (
            <>
              Written by AI, which can make mistakes. It has cost {dollars(state.cost)} for this book so far
              {ai?.id === "gemini" && state.cost > 0 ? ", or nothing if you’re on Gemini’s free plan" : ""}.
            </>
          )}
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

function Invitation({ state }: { state: GuideState }) {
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
        stays about three pages ahead while you read, and asks again when you start another chapter.
      </p>
      <button className="btn-main mt-4" onClick={() => void state.readOn()}>
        Start the guide for {dollars(state.offer.cost)}
      </button>
    </div>
  );
}

function Section({
  title,
  more,
  onMore,
  children,
}: {
  title: string;
  more?: string;
  onMore?: () => void;
  children: ReactNode;
}) {
  const section = (
    <details open className="group/section mb-1 open:mb-6">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 text-leaf hover:underline [&::-webkit-details-marker]:hidden">
        <h2 className="font-semibold">{title}</h2>
        <Arrow className="group-open/section:rotate-180" />
      </summary>
      {children}
    </details>
  );
  if (!more) return section;
  return (
    <div className="relative">
      {section}
      <button className="absolute top-0 right-6 min-h-11 px-2 font-semibold hover:underline" onClick={onMore}>
        {more}
      </button>
    </div>
  );
}

function Entry({
  entry,
  notes,
  chapterTitle,
  onOpenPlace,
  onOpenNote,
  news,
  onTrace,
  onMore,
}: Pick<Props, "chapterTitle" | "onOpenPlace" | "onOpenNote" | "notes" | "onTrace"> & {
  entry: GuideEntry;
  news: News;
  onMore: () => void;
}) {
  const last = entry.facts.at(-1);
  return (
    <li>
      <Fold
        label={
          <>
            <span className="font-semibold">{entry.name}</span>
            <span
              className={`text-muted group-open:hidden ${
                // Three dots would give away that something is on its way.
                last && news.has(keyOf(last)) ? "block overflow-hidden whitespace-nowrap" : "line-clamp-1"
              }`}
            >
              {!last && entry.role}
              {last && <Learned text={last.text} lit={news.has(keyOf(last))} after={news.get(keyOf(last))} />}
            </span>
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
                  onPointerEnter={(e) => e.pointerType === "mouse" && onTrace(fact)}
                  onPointerLeave={(e) => e.pointerType === "mouse" && onTrace(null)}
                  onClick={() => onOpenPlace({ chapter: fact.chapter, offset: Math.max(0, fact.at - 1) })}
                >
                  <Learned text={fact.text} lit={news.has(keyOf(fact))} after={news.get(keyOf(fact))} />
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
          <button className="min-h-11 font-semibold text-leaf hover:underline" onClick={onMore}>
            More about {entry.name.replace(/^(The|An?) /, (word) => word.toLowerCase())}
          </button>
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
        <Arrow className="group-open:rotate-180" />
      </summary>
      {children}
    </details>
  );
}

function Arrow({ className }: { className: string }) {
  return (
    <svg
      width="12"
      height="8"
      viewBox="0 0 12 8"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      className={`shrink-0 text-muted transition-transform motion-reduce:transition-none ${className}`}
      aria-hidden
    >
      <path d="M1 1.5l5 5 5-5" />
    </svg>
  );
}
