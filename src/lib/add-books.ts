"use client";

import { useSyncExternalStore } from "react";
import { isBackupName } from "./backup";
import { addBook, db } from "./db";
import { BookError, parseEpub } from "./epub";
import { wrongFile } from "./refusals";
import { isFull } from "./storage";

/** Several books being added, or how that went. */
export interface Adding {
  /** The file being added now. Null once they've all been tried. */
  now: string | null;
  done: number;
  total: number;
  added: number;
  /** How many were in the library already. */
  here: number;
  failed: { name: string; why: string; refused?: boolean }[];
}

const listeners = new Set<() => void>();
// Kept here so that it carries on, and can be seen again, when the reader leaves the library and comes back.
let adding: Adding | null = null;
let queue: File[] = [];

function set(next: Adding | null) {
  adding = next;
  listeners.forEach((listener) => listener());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export const useAdding = () =>
  useSyncExternalStore(
    subscribe,
    () => adding,
    () => null,
  );

export const isAdding = () => !!adding?.now;

/** Puts away how it went. Does nothing while books are still being added. */
export function endAdding() {
  if (adding && !isAdding()) set(null);
}

/** Why a book couldn't be added, in words for the reader. */
export function whyNot(error: unknown): string {
  if (error instanceof BookError) return error.message;
  console.error(error);
  return isFull(error)
    ? "There isn’t enough storage space in this browser to add that book."
    : "Something went wrong opening that book. Please try again.";
}

/** Adds books one at a time, as each can take a lot of memory. Any that can't be added don't stop the others. */
export async function addBooks(files: File[]): Promise<void> {
  if (files.length === 0) return;
  if (adding && isAdding()) {
    queue.push(...files);
    set({ ...adding, total: adding.total + files.length });
    return;
  }
  queue = [...files];
  let state: Adding = { now: queue[0]!.name, done: 0, total: queue.length, added: 0, here: 0, failed: [] };
  set(state);

  let here: Set<string> | null = null;
  let full = false;
  for (let file = queue.shift(); file; file = queue.shift()) {
    // More files may have been given since the last one.
    state = { ...adding!, now: file.name };
    set(state);
    let result: Partial<Adding>;
    try {
      if (full) throw new BookError("There wasn’t enough storage space left in this browser.");
      if (isBackupName(file.name)) throw new BookError("This is a backup. To restore it, choose it by itself.");
      if (!/\.epub$/i.test(file.name)) throw wrongFile(file.name);
      here ??= new Set(await db.texts.toCollection().primaryKeys());
      const id = await addBook(await parseEpub(file));
      result = here.has(id) ? { here: state.here + 1 } : { added: state.added + 1 };
      here.add(id);
    } catch (e) {
      full ||= isFull(e);
      result = { failed: [...state.failed, { name: file.name, why: whyNot(e), refused: e instanceof BookError && !!e.refusal }] };
    }
    set({ ...adding!, ...result, done: state.done + 1 });
  }
  set({ ...adding!, now: null });
  // Ask the browser not to clear the library when it runs low on space.
  if (adding!.added > 0) void navigator.storage?.persist?.();
}
