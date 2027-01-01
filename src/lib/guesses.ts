"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { stateOf } from "./books";
import { newId } from "./browser";
import { db } from "./db";
import { later } from "./marker";
import type { Book, Guess, Place } from "./types";

/** What the reader thinks will happen, sealed until they finish the book. None of it is ever given to an AI. */

const NONE: Guess[] = [];

/** In the order of the book, and those from the same page in the order they were written. */
export const inOrder = (guesses: Guess[]): Guess[] =>
  [...guesses].sort((a, b) =>
    a.chapter === b.chapter && a.offset === b.offset ? a.createdAt - b.createdAt : later(a, b) === a ? 1 : -1,
  );

export const useGuesses = (bookId: string): Guess[] =>
  useLiveQuery(async () => inOrder(await db.guesses.where("bookId").equals(bookId).toArray()), [bookId]) ?? NONE;

/** Whether its words can't be seen. Someone reading a book again can still see what they guessed the first time. */
export const isSealed = (guess: Guess, book: Book) => guess.openedAt === undefined && stateOf(book) !== "finished";

export async function sealGuess(bookId: string, { chapter, offset }: Place, text: string): Promise<Guess> {
  const now = Date.now();
  const guess = { id: newId(), bookId, chapter, offset, text, createdAt: now, changedAt: now };
  await db.guesses.add(guess);
  return guess;
}

/** Unseals a book's guesses for good, once its ending has shown them. */
export async function openGuesses(bookId: string, now = Date.now()): Promise<void> {
  await db.guesses
    .where("bookId")
    .equals(bookId)
    .and((g) => g.openedAt === undefined)
    .modify({ openedAt: now, changedAt: now });
}
