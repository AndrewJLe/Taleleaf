import type { ReactNode } from "react";

export type StoryTab = "people" | "places" | "story";

/** Someone or something chosen in one of the tabs. Chapters go by their position in the book. */
export interface Pick {
  tab: StoryTab;
  id: string;
}

type Shape = "person" | "place" | "chapter";
const SHAPES: Record<Shape, string> = {
  person: "rounded-tl-[11%] rounded-tr-[50%] rounded-br-[11%] rounded-bl-[50%]",
  place: "rounded-[50%] rounded-bl-[11%]",
  chapter: "rounded-[16%]",
};

/** A letter or number on a leaf, a map pin or a tile. An outline means they've died, and grey that nobody knows who it is. */
export function Mark({
  letter,
  shape,
  state,
  size = "small",
}: {
  letter: string;
  shape: Shape;
  state?: "died" | "unknown" | null;
  size?: "small" | "medium" | "large";
}) {
  const colors =
    state === "died"
      ? "border-[1.5px] border-edge text-muted"
      : state === "unknown"
        ? "bg-shell text-muted"
        : "bg-note text-leaf-strong";
  return (
    <span
      aria-hidden
      className={`grid shrink-0 place-items-center font-serif font-semibold ${SHAPES[shape]} ${colors} ${
        size === "large"
          ? letter.length > 3
            ? "size-16 text-lg"
            : "size-16 text-[1.7rem]"
          : size === "medium"
            ? "size-13 text-[1.4rem]"
            : "size-9.5 text-base"
      }`}
    >
      {letter}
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
