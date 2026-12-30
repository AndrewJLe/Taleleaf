"use client";

import { useSyncExternalStore } from "react";
import { brief } from "./tidy";
import type { Note } from "./types";

/**
 * Asking before something is thrown away. Whatever took someone time to make, or goes from more than one place at
 * once, is asked about. What's quickly made again, such as a highlight without a note, only gets an Undo.
 */

export interface Asking {
  title: string;
  /** What else goes, and what stays. */
  body: string;
  /** What the button that does it says. */
  yes: string;
  /** What the other one says. */
  no?: string;
}

const listeners = new Set<() => void>();
let asking: { what: Asking; answer: (yes: boolean) => void } | null = null;

function set(next: typeof asking) {
  asking = next;
  listeners.forEach((listener) => listener());
}

/** Shows a question over whatever is on screen. Comes back with whether the answer was yes. */
export function askFirst(what: Asking): Promise<boolean> {
  asking?.answer(false);
  return new Promise((done) =>
    set({
      what,
      answer: (yes) => {
        set(null);
        done(yes);
      },
    }),
  );
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
export const useAsking = () =>
  useSyncExternalStore(
    subscribe,
    () => asking,
    () => null,
  );

/** What to ask before deleting some notes, if there's anything written in them. */
export function aboutDeleting(notes: Pick<Note, "text" | "quote">[]): Asking | null {
  const written = notes.filter((n) => n.text.trim());
  const [only] = notes;
  if (!only || (written.length === 0 && notes.length === 1)) return null;
  if (notes.length === 1) {
    return {
      title: "Delete this note?",
      body: `${brief(only.text)}${only.quote ? " Its highlight goes too." : ""}`,
      yes: "Delete note",
    };
  }
  const some =
    written.length === 0
      ? "They’re all highlights without anything written about them."
      : written.length === notes.length
        ? "What you wrote in them goes, and so do their highlights."
        : `You’ve written something in ${written.length} of them. Their highlights go too.`;
  return { title: `Delete ${notes.length} notes?`, body: some, yes: `Delete ${notes.length} notes` };
}

export async function mayDelete(notes: Pick<Note, "text" | "quote">[]): Promise<boolean> {
  const question = aboutDeleting(notes);
  return question === null || (await askFirst(question));
}
