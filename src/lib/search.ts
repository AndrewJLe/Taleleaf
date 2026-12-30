import { chapterText } from "./text";
import type { Chapter, Place } from "./types";

/** More than anyone would look through. */
export const MOST_FOUND = 200;
/** How much to show on each side of what was found, in characters. */
const AROUND = 60;

export interface Found {
  chapter: number;
  start: number;
  end: number;
  before: string;
  match: string;
  after: string;
}

/** Text to search in, without capitals, accents or curly quotes, and where each of its characters came from. */
interface Folded {
  text: string;
  from: number[];
}

/** Characters that take up no space, which some books have between words. */
const UNSEEN = /[\u2060\u00ad\u200b]/;
const SAME: Record<string, string> = { "’": "'", "‘": "'", "“": '"', "”": '"', "—": "-", "–": "-", "…": "." };

export function fold(source: string): Folded {
  let text = "";
  const from: number[] = [];
  let space = false;
  for (let i = 0; i < source.length; i++) {
    const c = source[i]!;
    if (UNSEEN.test(c)) continue;
    const blank = /\s/.test(c);
    if (blank && space) continue;
    space = blank;
    text += blank ? " " : (SAME[c] ?? c.normalize("NFD")[0]!.toLowerCase()[0]!);
    from.push(i);
  }
  return { text, from };
}

const folded = new WeakMap<Chapter, { source: string; folded: Folded }>();
function read(chapter: Chapter) {
  let known = folded.get(chapter);
  if (!known) {
    const source = chapterText(chapter);
    folded.set(chapter, (known = { source, folded: fold(source) }));
  }
  return known;
}

/** Everywhere some words come up, up to a place in the book. */
export function search(chapters: Chapter[], query: string, until: Place): { found: Found[]; more: boolean } {
  const wanted = fold(query.trim()).text;
  const found: Found[] = [];
  if (!wanted) return { found, more: false };
  for (const [index, chapter] of chapters.entries()) {
    if (index > until.chapter) break;
    const { source, folded } = read(chapter);
    const limit = index === until.chapter ? until.offset : source.length;
    for (let at = folded.text.indexOf(wanted); at >= 0; at = folded.text.indexOf(wanted, at + wanted.length)) {
      const start = folded.from[at]!;
      const end = folded.from[at + wanted.length - 1]! + 1;
      if (end > limit) break;
      if (found.length === MOST_FOUND) return { found, more: true };
      found.push({ chapter: index, start, end, match: source.slice(start, end), ...around(source, start, end, limit) });
    }
  }
  return { found, more: false };
}

/** The words on either side, from the same paragraph and never past the limit. */
function around(source: string, start: number, end: number, limit: number) {
  const line = source.lastIndexOf("\n", start - 1) + 1;
  let from = Math.max(line, start - AROUND);
  if (from > line) from = source.indexOf(" ", from) + 1 || from;
  if (from > start) from = start;
  const stop = source.indexOf("\n", end);
  const last = Math.min(stop < 0 ? source.length : stop, limit);
  let to = Math.min(last, end + AROUND);
  if (to < last) to = Math.max(end, source.lastIndexOf(" ", to));
  return {
    before: (from > line ? "…" : "") + source.slice(from, start),
    after: source.slice(end, to) + (to < last ? "…" : ""),
  };
}
