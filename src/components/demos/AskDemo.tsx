"use client";

import type { CSSProperties } from "react";
import { Bookmark } from "../Bookmark";
import { Pointer, Prop, Stage, Typed, typingTime, writingTime } from "./parts";
import { useScenes } from "./use-scenes";

const QUESTION = "Why did Dr. Mortimer leave the hospital?";
const REPLY = "He got married and needed a home of his own.";
const PAGES = 40;
/** How many have been read, and the one with the answer. */
const READ = 17;
const FOUND = 6;
/** How long looking at one page takes, in milliseconds. */
const LOOK = 75;

const [TYPE, SEND, SEARCH, FIND, ANSWER, FADE] = [1, 2, 3, 4, 5, 6];
const TIMES = [900, typingTime(QUESTION) + 700, 280, READ * LOOK + 500, 650, 6500, 450];

/** A question gets asked, and answered from the pages before the bookmark. */
export function AskDemo() {
  const { stage, step, playing, setPlaying, running } = useScenes(TIMES, ANSWER!);
  const answered = step >= ANSWER!;
  return (
    <Stage
      stage={stage}
      running={running}
      playing={playing}
      onPlaying={setPlaying}
      fading={step === FADE}
      story={`Someone asks: ${QUESTION} TaleLeaf looks back through the pages they’ve read, and answers: He got married and needed a home of his own. It shows the passage from Chapter I that says so.`}
    >
      <div className="flex h-full flex-col">
        <div className="px-5 pt-6 sm:px-8">
          <p className="font-semibold">Ask about the story so far</p>
          <div className="mt-2 flex items-center gap-3 rounded-lg border border-edge bg-page py-1.5 pr-1.5 pl-3.5">
            <span className="min-h-12 flex-1 content-center">
              <Typed text={QUESTION} on={step === TYPE} done={step > TYPE!} />
            </span>
            <Prop point="ask" pressed={step === SEND}>
              Ask
            </Prop>
          </div>
        </div>

        <div className="grid min-h-[13.5rem] flex-1 px-5 pt-5 *:[grid-area:1/1] sm:min-h-[11.5rem] sm:px-8">
          <p
            className={`text-muted transition-opacity duration-300 ${step === SEARCH || step === FIND ? "" : "opacity-0"}`}
          >
            Looking back through what you’ve read…
          </p>
          <div>
            <p className="text-lg">
              <Typed text={REPLY} on={answered} done={false} ai />
            </p>
            <div
              className="demo-rise mt-3.5 border-l-3 border-leaf pl-4"
              data-on={answered || undefined}
              style={{ "--after": `${writingTime(REPLY) + 150}ms` } as CSSProperties}
            >
              <p className="font-serif">
                “Yes, sir.{" "}
                <mark className="demo-mark" data-on={answered || undefined} style={{ transitionDelay: "1350ms" }}>
                  I married, and so left the hospital
                </mark>
                … It was necessary to make a home of my own.”
              </p>
              <p className="mt-0.5 text-sm text-muted">Chapter I</p>
            </div>
          </div>
        </div>

        {/* The book, seen from its edge. Only pages before the bookmark are ever looked at. */}
        <div className="bg-shell px-5 pt-7 pb-4 sm:px-8">
          <div className="relative flex h-11 items-end gap-[3px]">
            {Array.from({ length: PAGES }, (_, i) => (
              <span
                key={i}
                className="demo-page"
                data-ahead={i >= READ || undefined}
                data-looking={(step === SEARCH && i < READ) || undefined}
                data-found={(i === FOUND && step >= FIND!) || undefined}
                style={
                  {
                    height: `${78 + ((i * 7) % 5) * 5}%`,
                    // Backwards from the bookmark.
                    "--when": `${(READ - 1 - i) * LOOK}ms`,
                  } as CSSProperties
                }
              />
            ))}
            <span
              className="absolute -top-3.5 bottom-0 w-0.5 bg-leaf"
              style={{ left: `calc(${(READ / PAGES) * 100}% - 2px)` }}
            >
              <span className="absolute -top-1 -left-[5px]">
                <Bookmark filled />
              </span>
            </span>
          </div>
          <div className="mt-2 flex text-sm text-muted">
            <span style={{ width: `${(READ / PAGES) * 100}%` }} className="pr-2">
              Pages you’ve read
            </span>
            <span className="pl-1">Still ahead, so left out</span>
          </div>
        </div>
      </div>
      <Pointer stage={stage} at={step === TYPE || step === SEND ? "ask" : null} pressing={step === SEND} />
    </Stage>
  );
}
