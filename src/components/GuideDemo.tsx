"use client";

import { useState } from "react";

/** Real pages from the sample book, and what a guide would know after each. */
const PAGES = [
  {
    chapter: "Chapter I",
    text: [
      "Just under the head was a broad silver band nearly an inch across. “To James Mortimer, M.R.C.S., from his friends of the C.C.H.,” was engraved upon it, with the date “1884.”",
      "It was just such a stick as the old-fashioned family practitioner used to carry—dignified, solid, and reassuring.",
    ],
    name: "James Mortimer",
    learned: "His name is engraved on a walking stick, left behind at Baker Street.",
  },
  {
    chapter: "Chapter I",
    text: [
      "“Only that you have disarranged our little deductions. Your marriage, you say?”",
      "“Yes, sir. I married, and so left the hospital, and with it all hopes of a consulting practice. It was necessary to make a home of my own.”",
    ],
    name: "Dr. James Mortimer",
    learned: "A doctor, who left his hospital when he married.",
  },
  {
    chapter: "Chapter II",
    text: [
      "“I have in my pocket a manuscript,” said Dr. James Mortimer.",
      "“I observed it as you entered the room,” said Holmes.",
      "“It is an old manuscript.”",
    ],
    name: "Dr. James Mortimer",
    learned: "Has brought Holmes an old manuscript.",
  },
];

/** Shows the one idea behind TaleLeaf: turn the page, and only then does the guide know more. */
export function GuideDemo() {
  const [at, setAt] = useState(0);
  const page = PAGES[at]!;
  const last = at === PAGES.length - 1;

  return (
    <section
      aria-label="How the guide works"
      className="grid overflow-hidden rounded-[22px] bg-panel shadow-[0_40px_70px_-30px_rgb(0_0_0/0.5)] md:grid-cols-[1.35fr_1fr]"
    >
      <div className="flex min-h-[31rem] flex-col px-6 py-7 sm:min-h-[25rem] sm:px-10 sm:py-8">
        <p className="text-sm text-muted">The Hound of the Baskervilles, {page.chapter}</p>
        <div className="mt-5 space-y-3.5 font-serif text-lg leading-[1.65] sm:text-[19px]">
          {page.text.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>
        <div className="mt-auto flex items-center gap-5 pt-8">
          <button className="btn-main" onClick={() => setAt(last ? 0 : at + 1)}>
            {last ? "Start again" : "Read on"}
          </button>
          <span className="flex flex-1 gap-1.5" role="img" aria-label={`Page ${at + 1} of ${PAGES.length}`}>
            {PAGES.map((p, i) => (
              <span
                key={p.learned}
                className={`h-1 max-w-14 flex-1 rounded-full transition-colors ${i <= at ? "bg-leaf" : "bg-line"}`}
              />
            ))}
          </span>
        </div>
      </div>
      <div className="bg-shell px-6 py-7 sm:px-9 sm:py-8" aria-live="polite">
        <p className="text-sm text-muted">Your guide</p>
        <h2 className="mt-5 font-serif text-2xl font-semibold">{page.name}</h2>
        <ul className="mt-4 space-y-3">
          {PAGES.slice(0, at + 1).map((p, i) => (
            <li key={p.learned} className={i === at && at > 0 ? "learned" : ""}>
              {p.learned}
            </li>
          ))}
        </ul>
        <p className="mt-6 text-muted">
          {last ? "Every fact comes from a page you’ve read." : "That’s all you know so far."}
        </p>
      </div>
    </section>
  );
}
