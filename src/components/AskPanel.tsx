"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { type Ready, readyQuestions } from "@/lib/sample";
import { check, prepare } from "@/lib/ask";
import { askAi } from "@/lib/ai/ask-ai";
import { useConnection } from "@/lib/ai/connection";
import type { AiErrorCode } from "@/lib/ai/providers";
import { newId } from "@/lib/browser";
import { ASK } from "@/lib/prompts/ask";
import { db } from "@/lib/db";
import { problemWith } from "@/lib/storage";
import type { Guide } from "@/lib/guide";
import { reached } from "@/lib/marker";
import type { Passage } from "@/lib/selection";
import type { Asked, Book, Chapter, Place } from "@/lib/types";
import { openAiSettings } from "./AiSettings";
import { ConnectAi } from "./ConnectAi";
import { Problem } from "./Problem";
import { Quote } from "./Quote";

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
  onSaveNote: (text: string) => Promise<unknown>;
}

interface Asking {
  question: string;
  about: string;
}

export function AskPanel(props: Props) {
  const { open, book, chapters, marker, guide, about, onDropAbout, start, chapterTitle, onOpenPlace, onSaveNote } =
    props;
  const ai = useConnection();
  const [text, setText] = useState("");
  const [waiting, setWaiting] = useState<Asking | null>(null);
  const [failed, setFailed] = useState<{ code: AiErrorCode | "full"; asking: Asking } | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);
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

  async function tryReady({ question, answer, sources, marker }: Ready) {
    if (waiting) return;
    setWaiting({ question, about: "" });
    setFailed(null);
    // Long enough to see that it's looking back through the book.
    await new Promise((done) => setTimeout(done, 1100));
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
    setWaiting(null);
  }

  useEffect(() => {
    if (start) setText(start.text);
  }, [start]);
  useEffect(() => {
    if (open) box.current?.focus();
  }, [open, about, start]);

  async function ask(asking: Asking) {
    if (waiting) return;
    setWaiting(asking);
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
    if (!question || waiting) return;
    setText("");
    onDropAbout();
    void ask({ question, about: about?.quote ?? "" });
  }

  const someone = guide.characters[0]?.name;
  const ideas = [someone && `Who is ${someone}?`, "What just happened?", "Remind me of the story so far"];

  return (
    <div>
      {!ai && ready.length > 0 && (
        <>
          <h2 className="text-lg font-semibold">Ask about the story so far</h2>
          <p className="mt-2">
            {toTry.length > 0
              ? "Try one of these. Each answer uses only the pages you’ve read."
              : visible.length > 0
                ? "Read on for more questions to try."
                : "Read a page or two, and some questions to try will show here."}
          </p>
          <div className="mt-3.5 flex flex-col items-start gap-2">
            {toTry.map((r) => (
              <button
                key={r.question}
                className="min-h-11 rounded-lg border border-line px-3.5 py-2 text-left enabled:hover:bg-shell disabled:opacity-60"
                disabled={waiting !== null}
                onClick={() => void tryReady(r)}
              >
                {r.question}
              </button>
            ))}
          </div>
          <p className="mt-4 text-sm text-muted">
            These came with the sample book.{" "}
            <button className="min-h-8 font-semibold text-leaf hover:underline" onClick={openAiSettings}>
              Connect an AI
            </button>{" "}
            to ask your own.
          </p>
        </>
      )}
      {!ai && ready.length === 0 && (
        <ConnectAi>
          <h2 className="text-lg font-semibold">Ask about the story so far</h2>
          <p className="mt-2">
            Forgotten who someone is, or what just happened? Ask, and get an answer from only the pages you’ve read.
          </p>
        </ConnectAi>
      )}
      {ai && (
        <form onSubmit={submit}>
          {about && (
            <div className="mb-3">
              <Quote text={about.quote} />
              <button type="button" className="mt-1 min-h-8 text-sm text-muted hover:underline" onClick={onDropAbout}>
                Don’t ask about this passage
              </button>
            </div>
          )}
          <label htmlFor="question" className="mb-1.5 block font-semibold">
            {about ? "Your question about this passage" : "Ask about the story so far"}
          </label>
          <textarea
            id="question"
            ref={box}
            rows={2}
            maxLength={2000}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                submit();
              }
            }}
            className="block w-full resize-y rounded-lg border border-edge bg-page px-3 py-2.5"
          />
          <button className="btn-main mt-2" disabled={!text.trim() || waiting !== null}>
            Ask
          </button>
        </form>
      )}

      <div role="status">
        {waiting && (
          <div className="mt-5">
            <p className="font-semibold">{waiting.question}</p>
            <p className="mt-1 animate-pulse text-muted motion-reduce:animate-none">
              Looking back through what you’ve read…
            </p>
          </div>
        )}
        {failed && (
          <div className="mt-5">
            <p className="mb-2 font-semibold">{failed.asking.question}</p>
            <Problem code={failed.code} onRetry={() => void ask(failed.asking)} />
          </div>
        )}
      </div>

      {ai && saved && visible.length === 0 && !waiting && !failed && (
        <div className="mt-5">
          <div className="flex flex-col items-start gap-2">
            {ideas.map(
              (idea) =>
                idea && (
                  <button
                    key={idea}
                    className="min-h-11 rounded-lg border border-line px-3.5 text-left hover:bg-shell"
                    onClick={() => void ask({ question: idea, about: "" })}
                  >
                    {idea}
                  </button>
                ),
            )}
          </div>
          <p className="mt-5 text-sm text-muted">
            Each question sends {ai?.name} a few passages from pages you’ve read, and what your guide knows so far.
            Nothing after your reading marker is sent. A question usually costs a fraction of a cent.
          </p>
        </div>
      )}

      <ul className="mt-5">
        {visible.toReversed().map((item) => (
          <Answer
            key={item.id}
            item={item}
            chapterTitle={chapterTitle}
            onOpenPlace={onOpenPlace}
            onSaveNote={() => onSaveNote(`${item.question}\n${item.answer}`)}
          />
        ))}
      </ul>
    </div>
  );
}

function Answer({
  item,
  chapterTitle,
  onOpenPlace,
  onSaveNote,
}: Pick<Props, "chapterTitle" | "onOpenPlace"> & { item: Asked; onSaveNote: () => Promise<unknown> }) {
  const [noted, setNoted] = useState<"saved" | "failed" | null>(null);

  return (
    <li className="-mx-5 border-t border-line px-5 pt-4 pb-1.5">
      {item.about && (
        <div className="mb-1.5">
          <Quote text={item.about} />
        </div>
      )}
      <h3 className="font-semibold wrap-break-word">{item.question}</h3>
      {item.answer && <p className="mt-1.5 whitespace-pre-wrap wrap-break-word">{item.answer}</p>}
      {(item.trimmed || !item.answer) && (
        <p className="mt-1.5 text-sm text-muted">
          {!item.trimmed
            ? "There was no answer to this one. Try asking it another way."
            : `${item.answer ? "Part of this answer" : "This answer"} was left out because it used a name that hasn’t come up in what you’ve read.`}
        </p>
      )}
      {item.answer && item.sources.length > 0 && (
        <ul className="mt-2">
          {item.sources.map((source) => (
            <li key={`${source.chapter}:${source.start}`}>
              <button
                className="block w-full py-1.5 text-left hover:underline"
                onClick={() => onOpenPlace({ chapter: source.chapter, offset: source.start, end: source.end })}
              >
                <span className="line-clamp-2 font-serif">“{source.quote.replace(/^[“"]|[”"]$/g, "")}”</span>
                <span className="block text-sm text-muted">{chapterTitle(source.chapter)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex gap-4 text-sm text-muted">
        {item.answer && (
          <button
            className="min-h-11 enabled:hover:text-ink enabled:hover:underline"
            disabled={noted === "saved"}
            onClick={() =>
              void onSaveNote().then(
                () => setNoted("saved"),
                () => setNoted("failed"),
              )
            }
          >
            {noted === "saved" ? "Saved to notes" : noted === "failed" ? "Didn’t save. Try again" : "Save to notes"}
          </button>
        )}
        <button className="min-h-11 hover:text-ink hover:underline" onClick={() => void db.asked.delete(item.id)}>
          Delete
        </button>
      </div>
    </li>
  );
}
