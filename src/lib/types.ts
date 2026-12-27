/**
 * A book is stored as plain text, never as HTML. Every place in a book is a
 * chapter index plus a character offset into that chapter's text, so notes,
 * highlights and the spoiler limit can all point at an exact spot that does
 * not move when the screen or text size changes.
 */
export interface Mark {
  start: number;
  end: number;
  kind: "em" | "strong";
}

export interface Block {
  kind: "heading" | "paragraph";
  text: string;
  /** Italic and bold ranges, as offsets into `text`. */
  marks: Mark[];
}

export interface Chapter {
  title: string;
  blocks: Block[];
}

export interface Place {
  chapter: number;
  offset: number;
}

export interface Book {
  id: string;
  title: string;
  author: string;
  cover: Blob | null;
  /** Characters in each chapter. Enough to work out progress without loading the text. */
  chapterLengths: number[];
  /** The page you're on. */
  place: Place;
  /** The end of the last page you've really read. See marker.ts. */
  marker: Place;
  addedAt: number;
  lastReadAt: number | null;
}

/** Kept apart from Book so that listing the library never loads the text. */
export interface BookText {
  bookId: string;
  chapters: Chapter[];
}

/**
 * A highlight, a note, or both. A note made without selecting text has an empty
 * quote, and `start` and `end` both hold the page it was written on.
 */
export interface Note {
  id: string;
  bookId: string;
  chapter: number;
  start: number;
  end: number;
  quote: string;
  text: string;
  createdAt: number;
}

export interface ParsedBook {
  title: string;
  author: string;
  cover: Blob | null;
  chapters: Chapter[];
}
