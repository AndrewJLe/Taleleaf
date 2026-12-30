import { bestChain } from "./chain";
import { chapterNames } from "./chapter-names";
import { db } from "./db";
import { GUIDE_VERSION, guideAt } from "./guide";
import type { Numbers } from "./chapter-names";
import { shortName } from "./story";
import { chapterText } from "./text";
import type { Book, Chapter, GuidePart, Place } from "./types";

/** A reminder of where a book was left. */
export interface LastTime {
  /** What happened last, from the guide, or else the last words that were read. */
  kind: "story" | "words";
  text: string;
  /** The chapter it's from. */
  chapter: string;
}

/** About as much as shows beside a cover. */
const LONGEST = 190;

export async function lastTime(book: Book, numbers: Numbers): Promise<LastTime | null> {
  const [text, parts] = await Promise.all([db.texts.get(book.id), db.guide.where("bookId").equals(book.id).toArray()]);
  if (!text) return null;
  const names = chapterNames(
    text.chapters.map((c) => c.title),
    book.title,
    book.marker.chapter,
    numbers,
  );
  const found = lastEvent(parts, book.marker) ?? lastWords(text.chapters, book.marker);
  return found && { ...found, chapter: shortName(names[found.chapter] ?? "") };
}

type Found = Omit<LastTime, "chapter"> & { chapter: number };

/** The latest thing the guide has to say, up to the marker and no further. */
export function lastEvent(all: GuidePart[], marker: Place): Found | null {
  const fresh = bestChain(all.filter((p) => p.version === GUIDE_VERSION));
  const { story } = guideAt(fresh.length > 0 ? fresh : all.filter((p) => p.version !== GUIDE_VERSION), marker);
  const last = story.at(-1);
  if (!last) return null;
  // One stretch's worth, unless that says very little.
  const pieces = last.pieces.map((p) => p.text);
  const piece = pieces.at(-1) ?? last.text;
  return { kind: "story", text: piece.length < 80 ? pieces.slice(-2).join(" ") : piece, chapter: last.chapter };
}

/** The last few sentences before the marker. */
export function lastWords(chapters: Chapter[], marker: Place): Found | null {
  // At the very start of a chapter, the last thing read was the one before.
  const chapter = marker.offset > 0 ? marker.chapter : marker.chapter - 1;
  if (!chapters[chapter]) return null;
  const read = chapterText(chapters[chapter]).slice(0, marker.offset > 0 ? marker.offset : undefined);
  const end = read.slice(-LONGEST);
  const starts = [...end.matchAll(/(?:^|[.!?][”’"]?\s+|\n)(?=[“‘"]?\p{Lu})/gu)].map((m) => m.index + m[0].length);
  const from = read.length <= LONGEST ? 0 : (starts.find((s) => s > 0) ?? 0);
  const text = end.slice(from).replace(/\s+/g, " ").trim();
  return text ? { kind: "words", text, chapter } : null;
}
