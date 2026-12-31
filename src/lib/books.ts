import { inRank } from "./folders";
import { fingerprint } from "./hash";
import type { BookOrder } from "./settings";
import { sortName } from "./story";
import { progress } from "./text";
import type { Book, Shade } from "./types";

/** How books are named, looked for and put in order in the library. */

export const titleOf = (book: Pick<Book, "title" | "look">) => book.look?.title || book.title;
export const authorOf = (book: Pick<Book, "author" | "look">) => book.look?.author || book.author;

export type State = "reading" | "next" | "finished";
export const STATE_NAMES: Record<State, string> = {
  reading: "Reading",
  next: "Want to read",
  finished: "Finished",
};

/** Where a book has got to, unless the reader has said otherwise. */
export function stateOf(book: Book): State {
  if (book.finished ?? progress(book.chapterLengths, book.marker) === 1) return "finished";
  return book.lastReadAt === null ? "next" : "reading";
}

/** How much has been read, from 0 to 100. Never 100 until it's finished. */
export function percentRead(book: Book): number {
  const state = stateOf(book);
  if (state === "finished") return 100;
  if (book.lastReadAt === null) return 0;
  return Math.min(99, Math.round(progress(book.chapterLengths, book.marker) * 100));
}

export function progressLabel(book: Book): string {
  const state = stateOf(book);
  return state === "next" ? "Not started" : state === "finished" ? "Finished" : `${percentRead(book)}% read`;
}

/** What to offer once a book is finished: those already begun, then those waiting, the latest first in each. */
export function readNext(books: Book[], finished: string, onDevice: ReadonlySet<string>): Book[] {
  const open = sortBooks(books, "recent").filter((b) => b.id !== finished && onDevice.has(b.id));
  return (["reading", "next"] as const).flatMap((state) => open.filter((b) => stateOf(b) === state));
}

/** Colours for covers, deep enough for white words. */
export const COVERS: Shade[] = [
  [155, 33, 27],
  [203, 37, 24],
  [19, 40, 30],
  [37, 70, 28],
  [349, 31, 42],
  [287, 20, 42],
  [189, 54, 26],
  [252, 22, 26],
];

/** The same plain cover every time, but not the same for every book. */
export function coverColor({ id, look }: Pick<Book, "id" | "look">): Shade {
  if (look?.color) return look.color;
  return COVERS[parseInt(fingerprint(id).slice(-5), 36) % COVERS.length]!;
}

const lastTouched = (b: Book) => b.lastReadAt ?? b.addedAt;
const compare = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: "base", numeric: true });
/** A surname, or all of a name that's only one word. */
const surname = (author: string) => author.trim().split(/\s+/).at(-1) ?? "";

/** `places` is the order of a folder that's been arranged by hand. */
export function sortBooks(books: Book[], order: BookOrder, places?: string[]): Book[] {
  const recent = [...books].sort((a, b) => lastTouched(b) - lastTouched(a));
  const byTitle = (a: Book, b: Book) => compare(sortName(titleOf(a)), sortName(titleOf(b)));
  if (order === "title") return recent.sort(byTitle);
  if (order === "author")
    return recent.sort((a, b) => compare(surname(authorOf(a)), surname(authorOf(b))) || byTitle(a, b));
  if (order === "recent") return recent;
  if (places) return recent.sort((a, b) => places.indexOf(a.id) - places.indexOf(b.id));
  return inRank(recent);
}

export function findBooks(books: Book[], query: string): Book[] {
  const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const wanted = plain(query).split(/\s+/).filter(Boolean);
  return books.filter((b) => {
    const text = plain(`${titleOf(b)} ${authorOf(b)}`);
    return wanted.every((w) => text.includes(w));
  });
}
