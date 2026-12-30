import type { ReactNode } from "react";
import "./listener.css";

/** Waiting for a question, hearing one being written, or looking for its answer. */
export type Mood = "ready" | "listening" | "thinking";

/** A leaf of its own, so that the browser can turn it without drawing it again. */
const Leaf = ({ side, children }: { side: "left" | "right"; children: ReactNode }) => (
  <span className={`sprout-flutter sprout-${side}`}>
    <span className="sprout-perk">
      <svg viewBox="0 0 48 48" className="sprout-leaf">
        {children}
      </svg>
    </span>
  </span>
);

/**
 * Something alive in the page. It breathes while it waits, perks up to listen, nods along as words are written, and
 * sways while it thinks. Each movement has its own layer, so that one never makes another jump.
 */
export function Sprout({ mood, beat = 0 }: { mood: Mood; /** Changes with every letter written. */ beat?: number }) {
  return (
    <span className="sprout" data-mood={mood} aria-hidden>
      <span className="sprout-glow">
        <span />
      </span>
      <span className="sprout-sway">
        {/* Two the same, so that each letter starts the other one's nod. */}
        <span className="sprout-nod" data-beat={beat === 0 ? undefined : beat % 2}>
          <svg viewBox="0 0 48 48">
            <path className="sprout-stem" d="M24 41c0-7 .3-10.500 0-16.500" />
          </svg>
          <Leaf side="left">
            <path d="M24 26.500C13.500 27.500 8.500 21.500 8 12.500c9.500 0 15.500 4.500 16 14z" />
            <path className="sprout-vein" d="M23 25.500c-3.500-5-7-7.800-10.500-9.300" />
          </Leaf>
          <Leaf side="right">
            <path d="M24 24.500c-.3-9.500 4.500-15 14.500-16 .8 9.500-4.500 15.800-14.500 16z" />
            <path className="sprout-vein" d="M25 23.500c2.500-5 5.500-8.300 9.300-10.600" />
          </Leaf>
        </span>
      </span>
    </span>
  );
}

/** Where questions are asked. The sprout beside it, and a light going round it, show that someone's there. */
export function Listener({
  mood,
  says,
  beat,
  children,
}: {
  mood: Mood;
  says: string;
  beat?: number;
  children: ReactNode;
}) {
  return (
    <div className="listener" data-mood={mood}>
      <div className="flex items-center gap-2 pb-1.5 pl-1">
        <Sprout mood={mood} beat={beat} />
        <p
          key={says}
          role={mood === "thinking" ? "status" : undefined}
          className="listener-says font-serif text-[17px] text-muted"
        >
          {says}
        </p>
      </div>
      <div className="listener-box">
        <span className="listener-halo" aria-hidden>
          <span />
        </span>
        <span className="listener-light" aria-hidden>
          <span />
          <span />
        </span>
        <div className="relative rounded-[13px] bg-page">{children}</div>
      </div>
    </div>
  );
}
