"use client";

import { useState } from "react";
import "./typed.css";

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
  onDone?: () => void;
}

/** Words that type themselves. They take up their space from the start, so nothing around them moves. */
export function Typed({ text, on, done, ai = false, lit = false, after = 0, onDone }: TypedProps) {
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
            onAnimationEnd={at === text.length - 1 ? onDone : undefined}
            className={`${on ? "typed-letter" : "opacity-0"} ${lit ? "bg-note" : ""}`}
            style={{ animationDelay: `${after + at * pace}ms`, animationDuration: `${pace}ms` }}
          >
            {letter}
          </span>
        );
      })}
    </span>
  ));
}

/** Something the guide knows. When it's new it's written out as you watch, and stays highlighted for as long as it's lit. */
export function Learned({ text, lit, after = 0 }: { text: string; lit: boolean; after?: number }) {
  const [written, setWritten] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  if (!lit || written) {
    return (
      <span className={`box-decoration-clone transition-colors duration-1000 ${lit ? "bg-note text-ink" : ""}`}>
        {text}
      </span>
    );
  }
  return (
    <>
      <span className="sr-only">{text}</span>
      <span aria-hidden className="text-ink">
        <Typed text={text} on done={false} ai lit after={after} onDone={() => setWritten(true)} />
      </span>
    </>
  );
}
