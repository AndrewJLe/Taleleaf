"use client";

import type { Stamped } from "@/lib/types";
import { Learned } from "./Typed";

export type Fact = Stamped & { chapter: number };

export const keyOf = (fact: Fact) => `${fact.chapter}:${fact.at}:${fact.text}`;

interface Props {
  /** Oldest first. */
  facts: Fact[];
  chapterLabel: (chapter: number) => string;
  onOpen: (fact: Fact) => void;
  /** Smaller, for the panel beside the page. */
  small?: boolean;
  /** Called with a fact while the mouse is on it. */
  onPoint?: (fact: Fact | null) => void;
  /** What was only just learned, and how long each waits to be written. */
  news?: Map<string, number>;
}

/** What's known about someone, latest chapter first. Earlier chapters are a line each until they're opened. */
export function FactList({ facts, chapterLabel, onOpen, small = false, onPoint, news }: Props) {
  const groups: { chapter: number; facts: Fact[] }[] = [];
  for (const fact of facts) {
    const last = groups.at(-1);
    if (last?.chapter === fact.chapter) last.facts.push(fact);
    else groups.push({ chapter: fact.chapter, facts: [fact] });
  }
  groups.reverse();

  const words = small ? "leading-normal" : "font-serif text-lg leading-7";
  const item = (fact: Fact) => (
    <li key={keyOf(fact)}>
      <button
        title="See where it says this"
        className={`block w-full py-1 text-left decoration-edge underline-offset-4 hover:underline ${words}`}
        onPointerEnter={onPoint && ((e) => e.pointerType === "mouse" && onPoint(fact))}
        onPointerLeave={onPoint && ((e) => e.pointerType === "mouse" && onPoint(null))}
        onClick={() => onOpen(fact)}
      >
        <Learned text={fact.text} lit={news?.has(keyOf(fact)) ?? false} after={news?.get(keyOf(fact))} />
      </button>
    </li>
  );

  return (
    <div className="divide-y divide-line border-y border-line">
      {groups.map(({ chapter, facts }, i) => (
        <details key={chapter} open={i === 0} className="group/chapter">
          <summary
            className={`flex cursor-pointer list-none items-center gap-3 rounded-sm text-muted hover:text-ink [&::-webkit-details-marker]:hidden ${small ? "min-h-10" : "min-h-12"}`}
          >
            <span className={`shrink-0 ${small ? "text-sm" : ""}`}>{chapterLabel(chapter)}</span>
            <span
              className={`min-w-0 flex-1 truncate text-ink group-open/chapter:invisible ${small ? "" : "font-serif text-[17px]"}`}
            >
              {facts[0]!.text}
            </span>
            {facts.length > 1 && (
              <span className="shrink-0 text-sm group-open/chapter:hidden">{facts.length - 1} more</span>
            )}
            <svg
              width="12"
              height="8"
              viewBox="0 0 12 8"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              className="shrink-0 transition-transform group-open/chapter:rotate-180 motion-reduce:transition-none"
              aria-hidden
            >
              <path d="M1 1.5l5 5 5-5" />
            </svg>
          </summary>
          <ul className={small ? "-mt-1 pb-2" : "-mt-1 pb-3"}>{facts.map(item)}</ul>
        </details>
      ))}
    </div>
  );
}
