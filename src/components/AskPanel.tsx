"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { type FormEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { LONGEST } from "@/lib/limits";
import { type Ready, readyQuestions } from "@/lib/sample";
import { check, type Ending, endingOf, prepare } from "@/lib/ask";
import { askAi } from "@/lib/ai/ask-ai";
import { useConnection } from "@/lib/ai/connection";
import type { AiErrorCode } from "@/lib/ai/providers";
import { newId } from "@/lib/browser";
import { ASK } from "@/lib/prompts/ask";
import { db } from "@/lib/db";
import { draftOf, useDraft } from "@/lib/drafts";
import { problemWith } from "@/lib/storage";
import type { Guide } from "@/lib/guide";
import { reached } from "@/lib/marker";
import type { Passage } from "@/lib/selection";
import type { Asked, Book, Chapter, Place } from "@/lib/types";
import { askFirst } from "@/lib/ask-first";
import { offerUndo } from "@/lib/undo";
import { useAttention } from "@/lib/use-attention";
import type { SpringMood } from "@/spring/moods";
import { shortName } from "@/lib/story";
import { openAiSettings } from "./AiSettings";
import { ConnectAi } from "./ConnectAi";
import { BinIcon, CrossIcon } from "./icons";
import { Listener } from "./Listener";
import { Problem } from "./Problem";
import { Quote } from "./Quote";
import { useSome } from "./More";
import { PanelActions } from "./SidePanel";
import { Chevron } from "./story/parts";

interface Props {
  open: boolean;
  book: Book;
  chapters: Chapter[];
  marker: Place;
  guide: Guide;
  /** Selected text the question is about. */
  about: Passage | null;
  onDropAbout: () => void;
  /** A question to put in the box, to send or change. */
  start: { text: string } | null;
  chapterTitle: (chapter: number) => string;
  onOpenPlace: (place: Place & { end?: number }) => void;
}

/** How many questions show before the older ones are asked for. */
const PAST_SHOWN = 8;

/** How long he thinks before opening the book, says hello for, and shows how it turned out, in milliseconds. */
const PONDER = 1200;
const GREETING = 3600;
const ENDING = 5000;

const SAYS: Record<Ending, string> = {
  found: "Found it!",
  secret: "No spoilers from me!",
  sorry: "I couldn’t find that",
};

interface Asking {
  question: string;
  about: string;
}

export function AskPanel(props: Props) {
  const { open, book, chapters, marker, guide, about, onDropAbout, start, chapterTitle, onOpenPlace } = props;
  const ai = useConnection();
  const draft = useDraft(draftOf.question(book.id));
  const { text, write: setText } = draft;
  const [waiting, setWaiting] = useState<Asking | null>(null);
  const [failed, setFailed] = useState<{ code: AiErrorCode | "full"; asking: Asking } | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const [focused, setFocused] = useState(false);
  const [explaining, setExplaining] = useState(false);
  /** The answer that's open. Until one is picked it's the latest, and null once that's been folded away. */
  const [picked, setPicked] = useState<string | null | undefined>(undefined);
  /** The answer that has only just arrived. */
  const [fresh, setFresh] = useState<string | null>(null);
  const saved = useLiveQuery(() => db.asked.where("bookId").equals(book.id).sortBy("createdAt"), [book.id]);
  // If the marker is moved back, answers from further on would be spoilers.
  const visible = (saved ?? []).filter((a) => reached(marker, a.marker, book.chapterLengths));

  // The sample book has some answered questions, for trying this without an AI.
  const [ready, setReady] = useState<Ready[]>([]);
  useEffect(() => {
    let live = true;
    readyQuestions(book.id).then(
      (questions) => live && setReady(questions),
      (e) => console.error("Could not get the sample questions", e),
    );
    return () => {
      live = false;
    };
  }, [book.id]);
  /** The latest ones that fit what's been read and haven't been asked. */
  const toTry = ready
    .filter((r) => reached(marker, r.marker, book.chapterLengths))
    .filter((r) => !visible.some((v) => v.question === r.question))
    .slice(-3)
    .reverse();

  /** How the last question turned out, while he's still showing it. */
  const [ending, setEnding] = useState<Ending | null>(null);
  const arrived = (id: string, ending: Ending) => {
    setEnding(ending);
    setFresh(id);
    setPicked(undefined);
  };

  async function tryReady({ question, answer, sources, marker }: Ready) {
    if (waiting) return;
    setWaiting({ question, about: "" });
    setPicked(null);
    setFailed(null);
    // Long enough to see that it's looking back through the book.
    await new Promise((done) => setTimeout(done, PONDER + 900));
    const record: Asked = {
      ...{ question, answer, sources, marker },
      id: newId(),
      bookId: book.id,
      about: "",
      trimmed: false,
      createdAt: Date.now(),
      tokens: { input: 0, output: 0, cost: 0 },
    };
    await db.asked.add(record).catch((e: unknown) => {
      console.error("Could not keep the answer", e);
      setFailed({ code: problemWith(e), asking: { question, about: "" } });
    });
    arrived(record.id, "found");
    setWaiting(null);
  }

  /** The question he's done thinking about, and is looking up. */
  const [pondered, setPondered] = useState<Asking | null>(null);
  useEffect(() => {
    if (!waiting) return;
    setEnding(null);
    const timer = setTimeout(() => setPondered(waiting), PONDER);
    return () => clearTimeout(timer);
  }, [waiting]);
  useEffect(() => {
    if (!ending) return;
    const timer = setTimeout(() => setEnding(null), ENDING);
    return () => clearTimeout(timer);
  }, [ending]);
  const [greeted, setGreeted] = useState(false);
  useEffect(() => {
    if (!open || greeted) return;
    const timer = setTimeout(() => setGreeted(true), GREETING);
    return () => clearTimeout(timer);
  }, [open, greeted]);
  const [attention, wake] = useAttention(open, text, focused, waiting, ending);

  const spring = ((): { mood: SpringMood; says: string } => {
    if (waiting) {
      return waiting !== pondered
        ? { mood: "thinking", says: "Hmm, let me think…" }
        : { mood: "reading", says: "Looking back through the book…" };
    }
    if (text.trim() && attention === "here") return { mood: "listening", says: "Go on, I’m listening" };
    // An answer that couldn't be fetched explains itself below.
    if (failed) return { mood: "sorry", says: "That didn’t work" };
    if (ending) return { mood: ending, says: SAYS[ending] };
    if (attention === "away") return { mood: "asleep", says: "Zzz…" };
    if (!greeted) return { mood: "hello", says: "Hello! What are you wondering?" };
    if (ai && focused && attention === "here") return { mood: "listening", says: "I’m listening" };
    return { mood: "idle", says: "Ready when you are" };
  })();

  useEffect(() => {
    if (start) setText(start.text);
  }, [start]);
  useEffect(() => {
    if (open) box.current?.focus();
  }, [open, about, start]);

  async function ask(asking: Asking) {
    if (waiting) return;
    setWaiting(asking);
    setPicked(null);
    setFailed(null);
    try {
      const { request: body, passages } = prepare(asking, chapters, marker, guide, visible, chapterTitle);
      const { answer, tokens } = await askAi(ASK, body);
      const checked = answer
        ? check(answer, asking, chapters, marker, passages)
        : { answer: "", trimmed: false, sources: [] };
      const record: Asked = {
        ...asking,
        ...checked,
        id: newId(),
        bookId: book.id,
        marker,
        createdAt: Date.now(),
        tokens,
      };
      await db.transaction("rw", db.books, db.asked, async () => {
        if (await db.books.get(book.id)) await db.asked.add(record);
      });
      arrived(record.id, endingOf(record, answer?.answered ?? false));
    } catch (error) {
      console.error("Could not answer", error);
      setFailed({ code: problemWith(error), asking });
    } finally {
      setWaiting(null);
    }
  }

  function submit(event?: FormEvent) {
    event?.preventDefault();
    const question = text.trim();
    if (!question || waiting) return box.current?.focus();
    setText("");
    onDropAbout();
    void ask({ question, about: about?.quote ?? "" });
  }

  const someone = guide.characters[0]?.name;
  const ideas = [someone && `Who is ${someone}?`, "What just happened?", "Remind me of the story so far"];
  const past = useSome(visible.toReversed(), PAST_SHOWN, "questions");
  const latest = visible.at(-1)?.id;
  const shown = picked === undefined ? latest : picked;

  const { mood, says } = spring;

  if (!ai && ready.length === 0) {
    return (
      <Listener telling mood={mood} says={says} onNear={wake}>
        <div className="p-4">
          <ConnectAi>
            <p>
              Forgotten who someone is, or what just happened? Ask, and get an answer from only the pages you’ve read.
            </p>
          </ConnectAi>
        </div>
      </Listener>
    );
  }

  return (
    <div>
      {ai && (
        <PanelActions>
          <button
            aria-label="What’s sent when you ask"
            title="What’s sent when you ask"
            aria-expanded={explaining}
            className="btn-icon"
            onClick={() => setExplaining(!explaining)}
          >
            <span
              aria-hidden
              className="grid size-5 place-items-center rounded-full border-[1.7px] border-current text-[13px] font-semibold"
            >
              ?
            </span>
          </button>
        </PanelActions>
      )}
      <Listener telling mood={mood} says={says} beat={text.length} onNear={wake}>
        {ai ? (
          <form onSubmit={submit}>
            {about && (
              <div className="flex items-start gap-1 border-b border-line py-2 pr-1.5 pl-3.5">
                <span className="line-clamp-2 min-w-0 flex-1">
                  <Quote text={about.quote} />
                </span>
                <button
                  type="button"
                  aria-label="Don’t ask about this passage"
                  title="Don’t ask about this passage"
                  className="btn-icon size-8"
                  onClick={onDropAbout}
                >
                  <CrossIcon size={12} />
                </button>
              </div>
            )}
            <div className="relative">
              <textarea
                ref={box}
                rows={2}
                maxLength={LONGEST.question}
                aria-label={about ? "Your question about this passage" : "Your question"}
                placeholder={about ? "What about this passage?" : "Ask about what you’ve read"}
                value={text}
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    submit();
                  }
                }}
                className="ask-words block max-h-60 w-full resize-none rounded-[10px] bg-transparent py-3 pr-14 pl-3.5 outline-none placeholder:text-muted placeholder:opacity-100"
              />
              <button
                aria-label="Ask"
                title="Ask"
                aria-disabled={!text.trim() || waiting !== null}
                className="absolute right-2 bottom-2 grid size-9.5 place-items-center rounded-[10px] bg-leaf text-on-leaf hover:bg-leaf-strong aria-disabled:cursor-default pointer-coarse:size-11"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
                  <path
                    d="M12 19.5V5M6 11l6-6 6 6"
                    stroke="currentColor"
                    strokeWidth="2.3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>
            </div>
          </form>
        ) : (
          <button
            className="flex min-h-13 w-full items-center px-3.5 text-left text-muted hover:text-leaf"
            onClick={openAiSettings}
          >
            <span>
              <span className="font-semibold text-leaf">Connect an AI</span> to ask your own questions
            </span>
          </button>
        )}
      </Listener>
      {explaining && ai && (
        <p className="mt-2.5 text-[15px] text-muted">
          Each question sends {ai.name} a few passages from pages you’ve read, and what your guide knows so far. Nothing
          after your reading marker is sent. A question usually costs a fraction of a cent.
        </p>
      )}

      {!ai && toTry.length > 0 && (
        <Ideas ideas={toTry.map((r) => r.question)} off={waiting !== null} onPick={(i) => void tryReady(toTry[i]!)} />
      )}
      {!ai && toTry.length === 0 && (
        <p className="mt-4 text-muted">
          {visible.length > 0
            ? "Read on for more questions to try."
            : "Read a page or two, and some questions to try will show here."}
        </p>
      )}
      {ai && saved && visible.length === 0 && !waiting && !failed && (
        <Ideas
          ideas={ideas.filter((i) => !!i) as string[]}
          onPick={(i) => void ask({ question: ideas.filter((i) => !!i)[i] as string, about: "" })}
        />
      )}

      <div role="status">
        {waiting && <p className="mt-4 px-1 font-semibold wrap-break-word">{waiting.question}</p>}
        {failed && (
          <div className="mt-4 px-1">
            <p className="mb-2 font-semibold wrap-break-word">{failed.asking.question}</p>
            <Problem code={failed.code} onRetry={() => void ask(failed.asking)} />
          </div>
        )}
      </div>

      <ul className="-mx-2 mt-3">
        {past.shown.map((item) => (
          <Answer
            key={item.id}
            item={item}
            open={item.id === shown}
            fresh={item.id === fresh}
            onFlip={() => {
              setFresh(null);
              setPicked(item.id === shown ? null : item.id);
            }}
            chapterTitle={chapterTitle}
            onOpenPlace={onOpenPlace}
          />
        ))}
      </ul>
      {past.more}
    </div>
  );
}

function Ideas({ ideas, off, onPick }: { ideas: string[]; off?: boolean; onPick: (index: number) => void }) {
  return (
    <ul className="-mx-2 mt-3">
      {ideas.map((idea, i) => (
        <li key={idea}>
          <button
            className="min-h-11 w-full rounded-lg px-3 py-1.5 text-left font-medium text-leaf enabled:hover:bg-shell disabled:opacity-50"
            disabled={off}
            onClick={() => onPick(i)}
          >
            {idea}
          </button>
        </li>
      ))}
    </ul>
  );
}

/** A question, and its answer once it's opened. */
function Answer({
  item,
  open,
  fresh,
  onFlip,
  chapterTitle,
  onOpenPlace,
}: Pick<Props, "chapterTitle" | "onOpenPlace"> & {
  item: Asked;
  open: boolean;
  /** Whether it has only just arrived, and comes out a word at a time. */
  fresh: boolean;
  onFlip: () => void;
}) {
  /** The chapter whose quotes are showing. */
  const [from, setFrom] = useState<number | null>(null);
  const chapters = [...new Set(item.sources.map((s) => s.chapter))];
  const quotes = item.sources.filter((s) => s.chapter === from);

  return (
    <li className="reveal">
      <h3>
        <button
          aria-expanded={open}
          className={`flex min-h-11 w-full items-center gap-2 rounded-lg px-3 py-1.5 text-left leading-snug hover:bg-shell ${open ? "font-semibold" : ""}`}
          onClick={onFlip}
        >
          <span className="min-w-0 flex-1 wrap-break-word">{item.question}</span>
          <Chevron className={`shrink-0 text-muted ${open ? "rotate-180" : ""}`} />
        </button>
      </h3>
      {open && (
        <div className="px-3 pt-0.5 pb-3">
          {item.about && (
            <div className="mb-2">
              <Quote text={item.about} />
            </div>
          )}
          {item.answer && (
            <p className="leading-normal whitespace-pre-wrap wrap-break-word">
              {fresh ? <Arriving text={item.answer} /> : item.answer}
            </p>
          )}
          {(item.trimmed || !item.answer) && (
            <p className="mt-1.5 text-sm text-muted">
              {!item.trimmed
                ? "There was no answer to this one. Try asking it another way."
                : `${item.answer ? "Part of this answer" : "This answer"} was left out because it used a name that hasn’t come up in what you’ve read.`}
            </p>
          )}
          <div className="mt-2 flex items-center gap-1.5">
            <span className="flex min-w-0 flex-1 flex-wrap gap-1.5">
              {item.answer &&
                chapters.map((chapter) => (
                  <button
                    key={chapter}
                    aria-expanded={from === chapter}
                    title="Where this comes from"
                    className="min-h-7.5 rounded-full bg-shell px-3 text-sm font-medium text-muted hover:bg-note hover:text-leaf-strong aria-expanded:bg-note aria-expanded:text-leaf-strong pointer-coarse:min-h-9.5"
                    onClick={() => setFrom(from === chapter ? null : chapter)}
                  >
                    {shortName(chapterTitle(chapter))}
                  </button>
                ))}
            </span>
            <button
              aria-label="Delete"
              title="Delete"
              className="btn-icon on-hover size-9"
              onClick={async () => {
                const ok = await askFirst({
                  title: "Delete this answer?",
                  body: `“${item.question}” and its answer go for good.`,
                  yes: "Delete answer",
                });
                if (!ok) return;
                await db.asked.delete(item.id);
                offerUndo("Deleted the answer", () => db.asked.put(item));
              }}
            >
              <BinIcon />
            </button>
          </div>
          {quotes.map((source) => (
            <Source key={source.start}>
              <p className="line-clamp-5 font-serif leading-normal">“{source.quote.replace(/^[“"]|[”"]$/g, "")}”</p>
              <button
                className="btn-text mr-0 -ml-2 min-h-8 text-[15px]"
                onClick={() => onOpenPlace({ chapter: source.chapter, offset: source.start, end: source.end })}
              >
                Go to passage
              </button>
            </Source>
          ))}
        </div>
      )}
    </li>
  );
}

const Source = ({ children }: { children: ReactNode }) => (
  <div className="mt-2 rounded-[10px] bg-shell px-3.5 pt-2.5 pb-1">{children}</div>
);

/** An answer that comes out a word at a time. It takes up its space from the start, so nothing around it moves. */
function Arriving({ text }: { text: string }) {
  // However long it is, it's all there within a second or so.
  const words = text.split(/(?<=\s)/);
  const pace = Math.min(28, 1100 / words.length);
  return words.map((word, i) => (
    <span key={i} className="ask-word" style={{ animationDelay: `${Math.round(i * pace)}ms` }}>
      {word}
    </span>
  ));
}
