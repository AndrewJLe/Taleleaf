import { BookError } from "./epub";

/** Why TaleLeaf can't open a file, when there's more to tell the reader than that it didn't work. */
export interface Refusal {
  kind: "locked" | "ticket" | "kindle" | "pdf" | "other";
  /** The book's title, or the file's name. */
  name: string;
}

const KINDS: [RegExp, Refusal["kind"], string][] = [
  [/\.acsm$/i, "ticket", "This is a ticket for a book that’s probably copy-protected, not the book itself."],
  [
    /\.(azw\d?|kfx|mobi|prc)$/i,
    "kindle",
    "This is a Kindle file, and TaleLeaf opens EPUB files. Amazon has EPUBs of some books.",
  ],
  [/\.pdf$/i, "pdf", "TaleLeaf can’t open PDFs yet. If you can get it as an EPUB, choose that."],
];

/** What's wrong with a file that isn't an EPUB, going by its name. */
export function wrongFile(name: string): BookError {
  const known = KINDS.find(([ending]) => ending.test(name));
  return new BookError(known?.[2] ?? "TaleLeaf opens EPUB files.", { kind: known?.[1] ?? "other", name });
}

/**
 * What can be picked as a book. Files that can't be opened are here too, so that someone who has one is told why,
 * rather than finding that it can't be chosen.
 */
export const PICKABLE = ".epub,application/epub+zip,.acsm,.azw,.azw3,.azw4,.kfx,.mobi,.prc,.pdf";
