import { type ReactNode, type RefObject, useLayoutEffect, useState } from "react";
import "./demos.css";

/** How long a letter takes to type, in milliseconds: a person's, and the AI's. */
const TYPING = 48;
const WRITING = 13;
export const typingTime = (text: string) => text.length * TYPING;
export const writingTime = (text: string) => text.length * WRITING;

interface TypedProps {
  text: string;
  on: boolean;
  done: boolean;
  /** Written by the AI, which is much quicker. */
  ai?: boolean;
  /** Comes out highlighted. */
  lit?: boolean;
  /** Milliseconds before it starts. */
  after?: number;
}

/** Words that type themselves. They take up their space from the start, so nothing around them moves. */
export function Typed({ text, on, done, ai = false, lit = false, after = 0 }: TypedProps) {
  if (done) return <span className={`transition-colors duration-700 ${lit ? "bg-note" : ""}`}>{text}</span>;
  const pace = ai ? WRITING : TYPING;
  // Kept in words, so that lines break where they will once it's done.
  let count = 0;
  return text.split(/(?<= )/).map((word, i) => (
    <span key={i} className="whitespace-pre-wrap">
      {[...word].map((letter) => {
        const at = count++;
        return (
          <span
            key={at}
            className={`${on ? "demo-letter" : "opacity-0"} ${lit ? "bg-note" : ""}`}
            style={{ animationDelay: `${after + at * pace}ms`, animationDuration: `${pace}ms` }}
          >
            {letter}
          </span>
        );
      })}
    </span>
  ));
}

/** Pages of a book, side by side. Reading on brings the next one in from the right, as in the reader. */
export function Sheets({ at, pages }: { at: number; pages: ReactNode[] }) {
  return (
    <div className="demo-sheets">
      {pages.map((page, i) => (
        <div key={i} className="demo-sheet" style={{ transform: `translateX(${(i - at) * 100}%)` }}>
          {page}
        </div>
      ))}
    </div>
  );
}

/** Someone's hand: a mouse pointer, or a fingertip on a touchscreen. It goes to whatever has `data-point={at}`. */
export function Pointer({
  stage,
  at,
  pressing,
}: {
  stage: RefObject<HTMLElement | null>;
  at: string | null;
  pressing: boolean;
}) {
  const [spot, setSpot] = useState<{ x: number; y: number } | null>(null);
  useLayoutEffect(() => {
    const target = at && stage.current?.querySelector(`[data-point="${at}"]`);
    if (!target) return;
    const box = target.getBoundingClientRect();
    const from = stage.current!.getBoundingClientRect();
    setSpot({ x: box.left - from.left + box.width * 0.6, y: box.top - from.top + box.height * 0.6 });
  }, [at, stage]);
  return (
    <div
      className="demo-pointer"
      data-shown={(at !== null && spot !== null) || undefined}
      data-pressing={pressing || undefined}
      style={spot ? { transform: `translate(${spot.x}px, ${spot.y}px)` } : undefined}
    >
      <svg width="22" height="26" viewBox="0 0 22 26" className="pointer-coarse:hidden">
        <path
          d="M2 2l0 18.5 4.8-4.4 3.4 7.4 3.7-1.7-3.3-7.2 6.6-.4z"
          fill="#17231e"
          stroke="#fff"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
      </svg>
      <i />
    </div>
  );
}

/** Stops or restarts a scene. Anything that keeps moving by itself needs one. */
export function PlayButton({
  playing,
  onChange,
  className = "",
}: {
  playing: boolean;
  onChange: (playing: boolean) => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-label={playing ? "Pause animation" : "Play animation"}
      className={`grid size-11 shrink-0 place-items-center rounded-full text-muted hover:text-ink ${className}`}
      onClick={() => onChange(!playing)}
    >
      <svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor" aria-hidden>
        {playing ? <path d="M2.5 1.5h3v11h-3zM8.5 1.5h3v11h-3z" /> : <path d="M3 1.2l9 5.8-9 5.8z" />}
      </svg>
    </button>
  );
}

/** What a scene plays on. `story` says the same thing in words, for people who can't see it. */
export function Stage({
  stage,
  running,
  playing,
  onPlaying,
  fading,
  story,
  className = "",
  children,
}: {
  stage: RefObject<HTMLDivElement | null>;
  running: boolean;
  playing: boolean;
  onPlaying: (playing: boolean) => void;
  /** While it goes back to the beginning. */
  fading: boolean;
  story: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      ref={stage}
      data-paused={!running || undefined}
      className={`demo relative overflow-hidden rounded-[22px] border border-line bg-panel shadow-[0_24px_48px_-28px_rgb(0_0_0/0.35)] ${className}`}
    >
      <p className="sr-only">{story}</p>
      <div aria-hidden className={`h-full transition-opacity duration-400 select-none ${fading ? "opacity-0" : ""}`}>
        {children}
      </div>
      <PlayButton playing={playing} onChange={onPlaying} className="absolute top-1.5 right-1.5 z-30" />
    </div>
  );
}

/** A button in a scene. It isn't a real one. */
export function Prop({ point, pressed, children }: { point?: string; pressed?: boolean; children: ReactNode }) {
  return (
    <span data-point={point} data-pressed={pressed || undefined} className="demo-prop btn-main min-h-10 px-4">
      {children}
    </span>
  );
}
