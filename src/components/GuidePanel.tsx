"use client";

import { Fragment, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useConnection } from "@/lib/ai/connection";
import { type GuideEntry, mentions, otherNames } from "@/lib/guide";
import type { Note, Place } from "@/lib/types";
import { roleOf, shortName } from "@/lib/story";
import type { GuideState } from "@/lib/use-guide";
import { openAiSettings } from "./AiSettings";
import { ConnectAi } from "./ConnectAi";
import { dollars, GuideOffer, isBehind } from "./GuideOffer";
import { Problem } from "./Problem";
import { type Fact, FactList, keyOf } from "./FactList";
import { midway, type StoryTab } from "./story/parts";
import { Leaf } from "./Leaf";
import { Spring, SpringTalk } from "./Spring";
import type { SpringMood } from "@/spring/moods";
import { Learned, writingTime } from "./Typed";

interface Props {
  state: GuideState;
  /** The part of the chapter on screen. */
  page: { chapter: number; start: number; end: number } | null;
  notes: Note[];
  chapterTitle: (chapter: number) => string;
  onOpenNote: (note: Note) => void;
  /** Points out the words behind a fact, while it's being looked at. */
  onTrace: (fact: Fact | null) => void;
  /** Shows the words behind a fact. */
  onOpenFact: (fact: Fact) => void;
  /** Who and what the page names. */
  here: GuideEntry[];
  /** Shows the story so far. */
  onRecap: () => void;
  /** Opens the full pages about people, places and the story. */
  onOpenStory: (tab: StoryTab, id?: string) => void;
}

/** What's new, and how long each waits to be written, so that they follow one another. */
type News = Map<string, number>;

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
  const { state, page, notes, chapterTitle, onOpenFact, onOpenNote, onTrace, onOpenStory, here, onRecap } = props;
  const { on, guide, parts, error, progress, readyMade, catchingUp } = state;
  const { characters, places, reveals, story } = guide;
  const ai = useConnection();
  const onPage = ({ chapter, at }: { chapter: number; at: number }) =>
    page !== null && chapter === page.chapter && at > page.start && at <= page.end;
  const facts = [
    ...[...characters, ...places].flatMap((entry) => entry.facts.map((fact) => ({ ...fact, name: entry.name }))),
    ...story.flatMap(({ chapter, pieces }) => pieces.map((piece) => ({ ...piece, chapter, name: null }))),
  ];
  const news = useNews(facts, state.opened, onPage);
  const caughtUp = useJustFinished(catchingUp, !!error);
  if (on === undefined) return null;
  if (parts.length === 0 && !catchingUp && !error) return <Invitation state={state} />;

  // Someone the page only hints at can still have something new to say about them.
  const fresh = new Set(facts.filter((fact) => fact.name !== null && onPage(fact)).map((fact) => fact.name));
  const present = [...here, ...[...characters, ...places].filter((e) => fresh.has(e.name) && !here.includes(e))];
  const latest = story.at(-1);
  /** Only the last few things to happen, and the chapter before if this one has barely begun. */
  const recap = latest && [...latest.pieces].slice(-2);
  const revealed = reveals.filter(onPage);
  const empty = characters.length + places.length + story.length === 0;
  const gaps = parts.filter((p) => p.skipped && p.chapter <= (story.at(-1)?.chapter ?? -1));

  const waiting = (on || readyMade) && empty && !catchingUp && !state.ended && !error;
  const met = present.map((e) => midway(e.name));
  const { mood, says } = ((): { mood: SpringMood; says: string } => {
    if (error) return { mood: "sorry", says: "That didn’t work" };
    if (on && !state.connected) return { mood: "pointing", says: "I need an AI to keep up" };
    if (catchingUp) {
      return { mood: "writing", says: state.updating ? "Improving your guide…" : "Catching up to your place…" };
    }
    if (caughtUp) return { mood: "found", says: "All caught up!" };
    if (!on && !readyMade) return { mood: "asleep", says: "Zzz…" };
    if (isBehind(state)) return { mood: "pointing", says: "You’re further on than I am" };
    if (waiting) return { mood: "reading", says: "Let’s see who turns up" };
    if (news.size > 0) return { mood: "pointing", says: "Here’s something new" };
    if (met.length === 0) return { mood: "reading", says: "Nobody I know is on this page" };
    if (met.length > 2) return { mood: "idle", says: `${met.length} familiar names on this page` };
    return { mood: "idle", says: `${upper(met.join(" and "))} ${met.length > 1 ? "are" : "is"} on this page` };
  })();

  return (
    <div>
      <SpringTalk telling live mood={mood} says={says} className="mb-4" />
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
              {progress.done} of {progress.needed} parts read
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

      {waiting && !caughtUp && (
        <p className="mb-5 text-muted">Characters, places and events will show here once you’ve read about them.</p>
      )}

      {revealed.map((r) => (
        <section key={r.entryId} className="mb-6 rounded-lg bg-notice px-4 py-3">
          <h2 className="font-semibold">You’ve just found out</h2>
          <p className="mt-1">
            {r.from} and {r.into} are the same.
          </p>
        </section>
      ))}

      {present.length > 0 && (
        <section className="mb-6">
          <h2 className="mb-1 font-semibold text-muted">On this page</h2>
          <ul className="-mx-2.5">
            {present.slice(0, MOST_HERE).map((item) => (
              <Entry
                key={item.id}
                entry={item}
                notes={notes.filter((n) => mentions(n, item, "full"))}
                chapterTitle={chapterTitle}
                onOpenFact={onOpenFact}
                onOpenNote={onOpenNote}
                news={news}
                fresh={item.facts.filter(onPage)}
                onTrace={(fact) => onTrace(fact && onPage(fact) ? fact : null)}
                onMore={() => onOpenStory(item.kind === "character" ? "people" : "places", item.id)}
              />
            ))}
          </ul>
        </section>
      )}

      {recap && recap.length > 0 && (
        <section className="mb-6">
          <h2 className="mb-1 font-semibold text-muted">
            {latest.chapter === page?.chapter
              ? "Just before this"
              : `Last, in ${shortName(chapterTitle(latest.chapter))}`}
          </h2>
          <p className="font-serif text-[17px] leading-normal">
            {recap.map((piece, i) => {
              const fact = { ...piece, chapter: latest.chapter };
              return (
                <Fragment key={piece.at}>
                  {i > 0 && " "}
                  <Learned text={piece.text} lit={news.has(keyOf(fact))} after={news.get(keyOf(fact))} />
                </Fragment>
              );
            })}
          </p>
          <button className="btn-text mt-1 min-h-11" onClick={onRecap}>
            The story so far
          </button>
        </section>
      )}

      {!empty && (
        <div className="mb-6 grid grid-cols-3 divide-x divide-line rounded-xl border border-line">
          <Count n={characters.length} of="Characters" onClick={() => onOpenStory("people")} />
          <Count n={places.length} of="Places" onClick={() => onOpenStory("places")} />
          <Count n={story.length} of="Chapters" onClick={() => onOpenStory("story")} />
        </div>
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

const upper = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Whether something that takes a while has only just been done. */
function useJustFinished(busy: boolean, failed: boolean): boolean {
  const [done, setDone] = useState(false);
  const was = useRef(busy);
  useEffect(() => {
    const finished = was.current && !busy && !failed;
    was.current = busy;
    if (!finished) return setDone(false);
    setDone(true);
    const timer = setTimeout(() => setDone(false), 5000);
    return () => clearTimeout(timer);
  }, [busy, failed]);
  return done;
}

function Invitation({ state }: { state: GuideState }) {
  const ai = useConnection();
  const pitch = (
    <>
      <Spring mood="pointing" size={112} className="-ml-2 mb-1" />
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

/** More than this and it's a crowd, best looked at on its own page. */
const MOST_HERE = 8;

function Count({ n, of, onClick }: { n: number; of: string; onClick: () => void }) {
  return (
    <button className="flex min-h-16 flex-col items-center justify-center hover:bg-tint" onClick={onClick}>
      <span className="font-serif text-xl leading-tight font-semibold text-leaf">{n}</span>
      <span className="text-sm font-semibold">{of}</span>
    </button>
  );
}

function Entry({
  entry,
  notes,
  chapterTitle,
  onOpenFact,
  onOpenNote,
  news,
  fresh,
  onTrace,
  onMore,
}: Pick<Props, "chapterTitle" | "onOpenFact" | "onOpenNote" | "notes" | "onTrace"> & {
  entry: GuideEntry;
  news: News;
  /** What this page says about them. */
  fresh: Fact[];
  onMore: () => void;
}) {
  const name = entry.name.replace(/^(The|An?) /, (word) => word.toLowerCase());
  return (
    <li>
      <details className="group rounded-xl open:my-1 open:bg-shell/60">
        <summary className="flex min-h-13 cursor-pointer list-none items-center gap-3 rounded-xl px-2.5 py-1.5 hover:bg-shell [&::-webkit-details-marker]:hidden">
          <Leaf entry={entry} />
          <span className="min-w-0 flex-1">
            <span className="block font-serif text-[17px] leading-snug font-semibold">{entry.name}</span>
            {roleOf(entry) && <span className="block leading-snug text-muted">{roleOf(entry)}</span>}
          </span>
          <svg
            width="12"
            height="8"
            viewBox="0 0 12 8"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            className="shrink-0 text-muted transition-transform group-open:rotate-180 motion-reduce:transition-none"
            aria-hidden
          >
            <path d="M1 1.5l5 5 5-5" />
          </svg>
        </summary>
        <div className="px-3 pb-2">
          {otherNames(entry).length > 0 && (
            <p className="mb-2 text-sm text-muted">
              Also called{" "}
              {otherNames(entry)
                .map((name) => name.replace(/^(The|An?) /, (word) => word.toLowerCase()))
                .join(", ")}
            </p>
          )}
          {entry.facts.length > 0 && (
            <FactList
              small
              facts={entry.facts}
              chapterLabel={(chapter) => shortName(chapterTitle(chapter))}
              onOpen={onOpenFact}
              onPoint={onTrace}
            />
          )}
          {notes.length > 0 && (
            <>
              <h3 className="mt-3 text-sm font-semibold">Your notes</h3>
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
          <button className="btn-text mt-1 min-h-11" onClick={onMore}>
            Everything about {name}
          </button>
        </div>
      </details>
      {fresh.length > 0 && (
        <ul className="mb-1.5 pl-14">
          {fresh.map((fact) => (
            <li key={keyOf(fact)}>
              <button
                className="block w-full rounded-md py-1 pr-2 text-left text-leaf hover:underline"
                onPointerEnter={(e) => e.pointerType === "mouse" && onTrace(fact)}
                onPointerLeave={(e) => e.pointerType === "mouse" && onTrace(null)}
                onClick={() => onOpenFact(fact)}
              >
                <span className="font-semibold">New: </span>
                <Learned text={fact.text} lit={news.has(keyOf(fact))} after={news.get(keyOf(fact))} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}
