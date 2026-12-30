import type { ReactNode } from "react";

export type StoryTab = "people" | "places" | "story";

/** Someone or something chosen in one of the tabs. Chapters go by their position in the book. */
export interface Pick {
  tab: StoryTab;
  id: string;
}

/** A chapter's number on a tile. */
export function ChapterMark({ number }: { number: string }) {
  return (
    <span
      aria-hidden
      className={`grid size-16 shrink-0 place-items-center rounded-[16%] bg-note font-serif font-semibold text-leaf-strong ${number.length > 3 ? "text-lg" : "text-[1.7rem]"}`}
    >
      {number}
    </span>
  );
}

export function Section({
  title,
  count,
  aside,
  children,
}: {
  title: string;
  count?: number;
  aside?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <section className="mt-7">
      <div className="mb-2 flex min-h-8 flex-wrap items-center justify-between gap-x-3">
        <h3 className="font-semibold">
          {title}
          {count ? <span className="ml-2 font-normal text-muted">{count}</span> : null}
        </h3>
        {aside}
      </div>
      {children}
    </section>
  );
}

export function Soon({ children }: { children: ReactNode }) {
  return (
    <span className="flex items-center gap-2 text-[15px] text-muted">
      {children}
      <span className="rounded-full bg-shell px-2.5 py-0.5 text-sm">Coming soon</span>
    </span>
  );
}

export function Chevron({ className = "" }: { className?: string }) {
  return (
    <svg
      width="12"
      height="8"
      viewBox="0 0 12 8"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`shrink-0 transition-transform motion-reduce:transition-none ${className}`}
      aria-hidden
    >
      <path d="M1 1.5l5 5 5-5" />
    </svg>
  );
}

export function BackArrow() {
  return (
    <svg
      width="9"
      height="14"
      viewBox="0 0 10 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M8.5 1.5L2 8l6.5 6.5" />
    </svg>
  );
}

/** "The" in front of a name is only a capital at the start. */
export const midway = (name: string) => name.replace(/^(The|An?) /, (word) => word.toLowerCase());
