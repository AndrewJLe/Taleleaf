import { authorOf, coverColor, sortBooks, stateOf, titleOf } from "./books";
import { newId } from "./browser";
import { LONGEST } from "./limits";
import { type Book, type Profile, type Shade, type Show, SHOWS } from "./types";

/**
 * What other people can see of a reader. It's a copy made of only what they've chosen to show, so nothing else
 * is ever where the public page could get at it.
 */

export const SHOW_NAMES: Record<Show, string> = {
  reading: "Reading now",
  favorites: "Favorite books",
  finished: "Finished",
  next: "Want to read",
};

export interface PublicBook {
  title: string;
  author: string;
  color: Shade;
}

export interface PublicProfile {
  name: string;
  /** Only the shelves that are shown. */
  shelves: { show: Show; count: number; books: PublicBook[] }[];
}

/** On each shelf. */
const MOST = 60;

export const isOn = (book: Book, show: Show) => (show === "favorites" ? !!book.favorite : stateOf(book) === show);

export function publicProfile(name: string, books: Book[], hidden: Show[] = []): PublicProfile {
  const recent = sortBooks(books, "recent");
  return {
    name,
    shelves: SHOWS.filter((show) => !hidden.includes(show)).map((show) => {
      const on = recent.filter((b) => isOn(b, show));
      return {
        show,
        count: on.length,
        books: on.slice(0, MOST).map((b) => ({
          title: titleOf(b).slice(0, LONGEST.title),
          author: authorOf(b).slice(0, LONGEST.title),
          color: coverColor(b),
        })),
      };
    }),
  };
}

/** What arrives from the internet is checked before it's shown. */
export function readPublic(data: unknown): PublicProfile | null {
  const { name, shelves } = (data ?? {}) as Partial<PublicProfile>;
  if (typeof name !== "string" || !Array.isArray(shelves)) return null;
  const text = (value: unknown) => (typeof value === "string" ? value : "");
  const shade = (value: unknown): Shade =>
    Array.isArray(value) && value.length === 3 && value.every(Number.isFinite) ? (value as Shade) : [155, 33, 27];
  return {
    name,
    shelves: shelves
      .filter((s) => SHOWS.includes(s?.show))
      .map(({ show, count, books }) => ({
        show,
        count: Number(count) || 0,
        books: (Array.isArray(books) ? books : []).map((b) => ({
          title: text(b?.title),
          author: text(b?.author),
          color: shade(b?.color),
        })),
      })),
  };
}

/** The end of a public page's address. The random part means that only someone with the link can find it. */
export function newHandle(name: string): string {
  const words = name
    .normalize("NFD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 24);
  return `${words || "reader"}-${newId().replaceAll("-", "").slice(0, 10)}`;
}

export const nameOf = (profile: Profile | undefined, account: string | null) => profile?.name || account || "Reader";
