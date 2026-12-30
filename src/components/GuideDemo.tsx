"use client";

import type { ReactNode } from "react";
import { PlayButton, Sheets, Typed, writingTime } from "./demos/parts";
import { useScenes } from "./demos/use-scenes";

/** Real pages from the sample book, what gives something away on each, and what a guide would know from it. */
const PAGES: { chapter: string; text: (mark: (words: string) => ReactNode) => ReactNode[]; learned: string }[] = [
  {
    chapter: "Chapter I",
    text: (mark) => [
      <>
        Just under the head was a broad silver band nearly an inch across. “{mark("To James Mortimer, M.R.C.S.")}, from
        his friends of the C.C.H.,” was engraved upon it, with the date “1884.”
      </>,
      "It was just such a stick as the old-fashioned family practitioner used to carry—dignified, solid, and reassuring.",
    ],
    learned: "His name is engraved on a walking stick, left behind at Baker Street.",
  },
  {
    chapter: "Chapter I",
    text: (mark) => [
      "“Only that you have disarranged our little deductions. Your marriage, you say?”",
      <>
        “Yes, sir. {mark("I married, and so left the hospital")}, and with it all hopes of a consulting practice. It was
        necessary to make a home of my own.”
      </>,
    ],
    learned: "A doctor, who left his hospital when he married.",
  },
  {
    chapter: "Chapter II",
    text: (mark) => [
      <>“{mark("I have in my pocket a manuscript")},” said Dr. James Mortimer.</>,
      "“I observed it as you entered the room,” said Holmes.",
      "“It is an old manuscript.”",
    ],
    learned: "Has brought Holmes an old manuscript.",
  },
];

/** On each page: time to read, a phrase is highlighted, the guide learns it, and the button is pressed. */
const PHASES = [1500, 1000, 3300, 260];
const [READ, , LEARNED, PRESS] = [0, 1, 2, 3];
const TIMES = PAGES.flatMap((_, i) => (i === PAGES.length - 1 ? [1500, 1000, 5000, 260] : PHASES));

/** Shows the one idea behind TaleLeaf: turn the page, and only then does the guide know more. */
export function GuideDemo() {
  const { stage, step, setStep, playing, setPlaying, running } = useScenes(TIMES, TIMES.length - 2);
  const at = Math.floor(step / PHASES.length);
  const phase = step % PHASES.length;
  const last = at === PAGES.length - 1;
  /** Facts known so far. */
  const known = at + (phase >= LEARNED! ? 1 : 0);
  function readOn() {
    const next = last ? 0 : at + 1;
    // While paused, nothing would come along to fill in the guide.
    setStep(next * PHASES.length + (playing ? READ! : LEARNED!));
  }

  return (
    <section
      ref={stage}
      aria-label="How the guide works"
      data-paused={!running || undefined}
      className="demo relative grid overflow-hidden rounded-[22px] border border-line bg-panel shadow-[0_24px_48px_-28px_rgb(0_0_0/0.35)] md:grid-cols-[1.35fr_1fr]"
    >
      <p className="sr-only">
        As you read three pages of The Hound of the Baskervilles, a guide learns one thing about Dr. James Mortimer from
        each, and shows nothing from later pages.
      </p>
      <div className="flex flex-col overflow-hidden">
        <div aria-hidden className="grid flex-1">
          <Sheets
            at={at}
            pages={PAGES.map((page, i) => (
              <div key={i} className="min-h-[21rem] px-6 pt-7 sm:min-h-[18.5rem] sm:px-10 sm:pt-8">
                <p className="text-sm text-muted">The Hound of the Baskervilles, {page.chapter}</p>
                <div className="mt-5 space-y-3.5 font-serif text-lg leading-[1.65] sm:text-[19px]">
                  {page
                    .text((words) => (
                      <mark className="demo-mark" data-on={i < at || (i === at && phase > READ!) || undefined}>
                        {words}
                      </mark>
                    ))
                    .map((line, j) => (
                      <p key={j}>{line}</p>
                    ))}
                </div>
              </div>
            ))}
          />
        </div>
        <div className="relative z-10 flex items-center gap-5 bg-panel px-6 pt-4 pb-6 sm:px-10 sm:pb-7">
          <button className="demo-prop btn-main min-w-28" data-pressed={phase === PRESS || undefined} onClick={readOn}>
            {last && phase >= LEARNED! ? "Start again" : "Read on"}
          </button>
          <span className="flex flex-1 gap-1.5" role="img" aria-label={`Page ${at + 1} of ${PAGES.length}`}>
            {PAGES.map((p, i) => (
              <span key={p.learned} className="h-1 max-w-14 flex-1 overflow-hidden rounded-full bg-line">
                <span
                  className={`block h-full origin-left rounded-full bg-leaf transition-transform duration-700 ${i <= at ? "" : "scale-x-0"}`}
                />
              </span>
            ))}
          </span>
          <PlayButton playing={playing} onChange={setPlaying} className="-mr-3" />
        </div>
      </div>
      <div aria-hidden className="bg-shell px-6 py-7 sm:px-9 sm:py-8">
        <p className="text-sm text-muted">Your guide, up to {PAGES[at]!.chapter}</p>
        <h2 className="mt-5 font-serif text-2xl font-semibold">
          {/* He's only called a doctor once the book does. */}
          <span className="demo-doctor" data-on={known > 1 || undefined}>
            Dr.{" "}
          </span>
          James Mortimer
        </h2>
        <ul className="mt-4 space-y-3">
          {PAGES.map((page, i) => (
            <li key={page.learned}>
              <Typed text={page.learned} on={i < known} done={i < at} ai lit={i === at} />
              <span
                className={`block text-sm text-muted ${i < known ? "opacity-100 transition-opacity duration-300" : "opacity-0"}`}
                style={{ transitionDelay: `${writingTime(page.learned)}ms` }}
              >
                {page.chapter}
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-5 text-muted">
          {known === PAGES.length ? "Every fact comes from a page you’ve read." : "That’s all you know so far."}
        </p>
      </div>
    </section>
  );
}
