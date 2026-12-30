import type { Color } from "./colors";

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
  /** Made from the book itself, so it's the same on every device. See bookKey in db.ts. */
  id: string;
  title: string;
  author: string;
  /** Characters in each chapter. Enough to work out progress without loading the text. */
  chapterLengths: number[];
  /** The page you're on. */
  place: Place;
  /** The end of the last page you've really read. See marker.ts. */
  marker: Place;
  /** Whether the reader has asked for the AI story guide. */
  guideOn?: boolean;
  /** How many stretches of the book the reader has agreed to have read, by the rules of this version. See guide.ts. */
  guideTo?: { version: number; count: number };
  /** Tokens spent on guides that have since been replaced. */
  guideSpent?: Tokens;
  /** Set by the reader, for a book that they're done with before its last page, or reading again. */
  finished?: boolean;
  addedAt: number;
  lastReadAt: number | null;
}

/** Kept apart from Book because a record is always written whole, and Book is saved on every page turn. */
export interface BookCover {
  bookId: string;
  image: Blob;
}

/** Kept apart from Book so that listing the library never loads the text. */
export interface BookText {
  bookId: string;
  chapters: Chapter[];
  /** Missing from books added before pictures and footnotes were kept. */
  extras?: Extras;
}

/**
 * What a book has besides its words. It's kept apart from them because every place in a book is counted in
 * characters, and those counts can't change once there are notes.
 */
export interface Extras {
  pictures: Picture[];
  footnotes: Footnote[];
}

/** A picture, shown just before the paragraph that starts at `at`, or after the last one. */
export interface Picture {
  /** Its file, in the pictures table. */
  id: string;
  chapter: number;
  at: number;
  width: number;
  height: number;
  alt: string;
}

export interface PictureFile {
  id: string;
  bookId: string;
  image: Blob;
}

/** A footnote. Its mark is either words in the book, or left out of them, in which case `start` is `end`. */
export interface Footnote {
  chapter: number;
  start: number;
  end: number;
  mark: string;
  text: string;
}

/** A page to come back to. */
export interface Bookmark extends Place {
  id: string;
  bookId: string;
  /** The words it starts with, to know it by. */
  quote: string;
  createdAt: number;
}

/** A word that was looked up, with where it was met. */
export interface Word {
  id: string;
  bookId: string;
  word: string;
  meaning: string;
  /** The sentence it was in. */
  sentence: string;
  chapter: number;
  start: number;
  end: number;
  createdAt: number;
}

/** What the reader has made of a highlight colour. */
export interface Tag {
  id: Color;
  /** Empty to go by the colour's own name. */
  name: string;
  /** Whether it's among those offered. */
  on: boolean;
  changedAt: number;
}

/**
 * A highlight, a note, or both. A note made without selecting text has an empty
 * quote, and `start` and `end` both hold the page it was written on. Combining
 * notes can leave one with several highlights: the first here, the rest in `more`.
 */
export interface Note {
  id: string;
  bookId: string;
  chapter: number;
  start: number;
  end: number;
  quote: string;
  /** The colour of its highlight, unless that's the usual one. */
  color?: Color;
  text: string;
  createdAt: number;
  more?: Source[];
  /** Notes this one is linked to. A link counts from both sides. */
  related?: string[];
  about?: Subject;
  /** Whether it's only a small tab beside the text. */
  tucked?: true;
  /** Where it goes among the others, once the reader has arranged them. */
  rank?: number;
}

/**
 * What a note is about, if it was written on the page of someone or something in the story. People and
 * places go by name, because their ids change whenever a guide is remade.
 */
export type Subject = { kind: "character" | "place"; name: string } | { kind: "chapter"; chapter: number };

/** Words in the book that back something up. */
export interface Source {
  chapter: number;
  start: number;
  end: number;
  quote: string;
  /** When it's a highlight, and not in the usual colour. */
  color?: Color;
}

/** A change to the reader's notes, waiting for their yes or no. */
export type Suggestion =
  | { kind: "combine"; notes: { id: string; text: string }[]; text: string; proof?: Source[] }
  | { kind: "link"; notes: [string, string]; why: string; proof?: Source[] }
  | { kind: "fill"; note: string; text: string; source: Place };

/** The latest tidy-up of a book's notes. */
export interface Tidy {
  bookId: string;
  suggestions: Suggestion[];
  /** Keys of suggestions the reader has refused. */
  refused: string[];
  /** Notes that were left out because there were too many. */
  left: number;
  /** How many suggestions there were to begin with. */
  found?: number;
}

export interface Tokens {
  input: number;
  output: number;
  /** US dollars, at the prices of the AI that was used. */
  cost?: number;
}

/** A question about the story, with its answer. */
export interface Asked {
  id: string;
  bookId: string;
  question: string;
  /** Selected text the question is about, or "". */
  about: string;
  /** Empty if nothing in the answer could be shown. */
  answer: string;
  /** Whether part of the answer was left out as a possible spoiler. */
  trimmed: boolean;
  sources: Source[];
  /** How far the reader had read. The answer is hidden if the marker moves back before this. */
  marker: Place;
  createdAt: number;
  tokens: Tokens;
}

/** Words from the guide, and the offset a reader must have reached to see them. */
export interface Stamped {
  text: string;
  at: number;
  /** The words in the book that show it. Guides made before this was kept only have `at`, where those end. */
  proof?: { start: number; end: number };
}

/** What someone or somewhere is called. */
export interface Named extends Stamped {
  /** False for a description, such as "the strange man", which could fit someone else elsewhere. */
  real?: boolean;
}

/** What one stretch of a chapter says about someone or somewhere. */
export interface GuideFacts {
  id: string;
  kind: "character" | "place";
  names: Named[];
  facts: Stamped[];
  /** Who or what this is, in words that make sense by themselves: "Holmes’s friend", never "his friend". */
  role?: Stamped;
  /** The main thing they do here, in a few words that follow their name. */
  deed?: Stamped;
  /** Where they are, as the id of a place. */
  seen?: { place: string; at: number };
  /** Where the reader learns that they have died. */
  died?: number;
}

/** How two people are connected, said from both sides. */
export interface Tie {
  a: string;
  b: string;
  /** What the first is to the second, and the other way round. */
  ofA: string;
  ofB: string;
  at: number;
}

/** What one stretch of a chapter adds to the story guide. See guide.ts. */
export interface GuidePart {
  id: string;
  bookId: string;
  /** The rules it was made with. See GUIDE_VERSION in guide.ts. */
  version?: number;
  /** The id of the part before this one, or null for the first. See chain.ts. */
  prev?: string | null;
  /** Position among all the book's stretches, from 0. */
  index: number;
  chapter: number;
  start: number;
  end: number;
  entries: GuideFacts[];
  /** Only guides that keep track of connections have this. */
  ties?: Tie[];
  /** Two entries that turn out to be the same person or place. */
  merges: { from: string; into: string; at: number }[];
  summary: string;
  /** The AI gave no usable answer for this stretch, so the guide has a gap here. */
  skipped?: boolean;
  tokens: Tokens;
}

export interface ParsedBook {
  title: string;
  author: string;
  cover: Blob | null;
  chapters: Chapter[];
  extras?: Extras;
  /** The files of its pictures, by id. */
  images?: Map<string, Blob>;
}
