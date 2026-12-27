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
  /** Whether the reader has asked for the AI story guide. */
  guideOn?: boolean;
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

/** Words from the guide, and the offset a reader must have reached to see them. */
export interface Stamped {
  text: string;
  at: number;
}

/** What one stretch of a chapter adds to the story guide. See guide.ts. */
export interface GuidePart {
  id: string;
  bookId: string;
  /** Position among all the book's stretches, from 0. */
  index: number;
  chapter: number;
  start: number;
  end: number;
  entries: { id: string; kind: "character" | "place"; names: Stamped[]; facts: Stamped[] }[];
  /** Two entries that turn out to be the same person or place. */
  merges: { from: string; into: string; at: number }[];
  summary: string;
  /** Claude gave no usable answer for this stretch, so the guide has a gap here. */
  skipped?: boolean;
  tokens: { input: number; output: number };
}

export interface ParsedBook {
  title: string;
  author: string;
  cover: Blob | null;
  chapters: Chapter[];
}
