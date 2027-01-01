"use client";

import { useSyncExternalStore } from "react";
import type { Source } from "./types";
import { offerUndo } from "./undo";

/**
 * What's been written but not saved yet. It's kept on this device with every key pressed, so that turning the page,
 * opening something else or closing the tab never loses it. Only saving or cancelling ends one.
 */

export interface Draft {
  text: string;
  /** Tags for a note, by id. */
  tags?: string[];
  at: number;
  /** The words it's about, for going back to them. */
  passage?: Source;
}

type Drafts = Readonly<Record<string, Draft>>;

const KEY = "taleleaf:drafts";
const NONE: Drafts = {};
/** Long enough to come back to, but not to be kept forever. */
const KEPT_FOR = 60 * 86_400_000;

const listeners = new Set<() => void>();
let current: Drafts | null = null;

export function parseDrafts(saved: string | null, now = Date.now()): Drafts {
  try {
    const all = Object.entries((JSON.parse(saved ?? "{}") as Record<string, Draft> | null) ?? {});
    return Object.fromEntries(all.filter(([, d]) => typeof d?.text === "string" && now - d.at < KEPT_FOR));
  } catch {
    return NONE;
  }
}

function read(): Drafts {
  if (!current) {
    try {
      current = parseDrafts(localStorage.getItem(KEY));
    } catch {
      // Storage can be blocked. Drafts then last until the page is closed.
      current = NONE;
    }
  }
  return current;
}

function put(next: Drafts) {
  current = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // See read().
  }
  listeners.forEach((listener) => listener());
}

/** Keeps other open tabs in step. */
function onStorage(event: StorageEvent) {
  if (event.key !== KEY && event.key !== null) return;
  current = parseDrafts(event.newValue);
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  if (listeners.size === 0) window.addEventListener("storage", onStorage);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener("storage", onStorage);
  };
}

export const useDrafts = (): Drafts => useSyncExternalStore(subscribe, read, () => NONE);

/** What a draft is of. Everything in a book starts with the book's id, so that it goes when the book does. */
export const draftOf = {
  passage: (bookId: string, { chapter, start, end }: Pick<Source, "chapter" | "start" | "end">) =>
    `${bookId}|passage|${chapter}:${start}:${end}`,
  newNote: (bookId: string) => `${bookId}|new`,
  note: (bookId: string, id: string) => `${bookId}|note|${id}`,
  about: (bookId: string, about: unknown) => `${bookId}|about|${JSON.stringify(about)}`,
  line: (bookId: string, what: "headline" | "name" | "card", kind: string, name: string) =>
    `${bookId}|${what}|${kind}|${name}`,
  guess: (bookId: string) => `${bookId}|guess`,
  question: (bookId: string) => `${bookId}|question`,
};

export const isPassage = (bookId: string, key: string) => key.startsWith(`${bookId}|passage|`);

export function dropDraft(key: string) {
  if (!(key in read())) return;
  const { [key]: _gone, ...rest } = read();
  put(rest);
}

export const dropDraftsOf = (bookId: string) =>
  put(Object.fromEntries(Object.entries(read()).filter(([key]) => !key.startsWith(`${bookId}|`))));

/** Throws a draft away on purpose, with a way to get it back. */
export function discardDraft(key: string, label: string) {
  const draft = read()[key];
  if (!draft) return;
  dropDraft(key);
  if (draft.text.trim() || draft.tags?.length) offerUndo(label, () => put({ ...read(), [key]: draft }));
}

const NO_TAGS: string[] = [];
const alike = (a: string[], b: string[]) => a.length === b.length && a.every((id) => b.includes(id));

/** Text being written, and any tags for it, starting from what's saved. `done` is for once it has been saved. */
export function useDraft(
  key: string,
  saved = "",
  { passage, tags = NO_TAGS }: { passage?: Source; tags?: string[] } = {},
) {
  const draft = useDrafts()[key];
  const change = (to: { text?: string; tags?: string[] }) => {
    // As it is now, since a new tag takes a moment to be made.
    const next = { text: saved, tags, ...read()[key], ...to };
    if (next.text === saved && alike(next.tags, tags)) dropDraft(key);
    else put({ ...read(), [key]: { ...next, at: Date.now(), ...(passage && { passage }) } });
  };
  return {
    text: draft?.text ?? saved,
    tags: draft?.tags ?? tags,
    /** Whether there's anything that would be lost. */
    unsaved: draft !== undefined,
    write: (text: string) => change({ text }),
    addTag: (id: string) => change({ tags: [...new Set([...(read()[key]?.tags ?? tags), id])] }),
    dropTag: (id: string) => change({ tags: (read()[key]?.tags ?? tags).filter((t) => t !== id) }),
    done: () => dropDraft(key),
  };
}
