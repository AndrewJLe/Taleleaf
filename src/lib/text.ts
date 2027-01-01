import type { Block, Chapter, Note, Place, Source } from "./types";

/** Where each block starts in its chapter. Blocks are joined by one line break. */
export function blockStarts(blocks: Block[]): number[] {
  let at = 0;
  return blocks.map((block) => {
    const start = at;
    at += block.text.length + 1;
    return start;
  });
}

export function chapterText(chapter: Chapter): string {
  return chapter.blocks.map((block) => block.text).join("\n");
}

export function chapterLength(chapter: Chapter): number {
  return Math.max(0, chapter.blocks.reduce((sum, b) => sum + b.text.length + 1, 0) - 1);
}

/** How far through the book a place is, from 0 to 1. */
export function progress(chapterLengths: number[], place: Place): number {
  const total = chapterLengths.reduce((a, b) => a + b, 0);
  if (total === 0) return 0;
  const before = chapterLengths.slice(0, place.chapter).reduce((a, b) => a + b, 0);
  return Math.min(1, (before + place.offset) / total);
}

/** Narrows a stretch of text so it doesn't begin or end with white space. Null if nothing is left. */
export function trimSpan(text: string, start: number, end: number): { start: number; end: number } | null {
  let from = Math.max(0, start);
  let to = Math.min(text.length, end);
  while (from < to && /\s/.test(text[from]!)) from++;
  while (to > from && /\s/.test(text[to - 1]!)) to--;
  return from < to ? { start: from, end: to } : null;
}

const LETTER = /[\p{L}\p{M}\p{N}]/u;

/** Widens a stretch of text so it doesn't cut a word in half. */
export function wholeWords(text: string, start: number, end: number): { start: number; end: number } {
  const joined = (at: number) => at > 0 && at < text.length && LETTER.test(text[at - 1]!) && LETTER.test(text[at]!);
  let from = start;
  let to = end;
  while (joined(from)) from--;
  while (joined(to)) to++;
  return { start: from, end: to };
}

/** The sentence some words are in, going no further than `limit`. */
export function sentenceAround(
  text: string,
  start: number,
  end: number,
  limit: number,
): { start: number; end: number } {
  const before = text.slice(0, start);
  const from = Math.max(before.lastIndexOf("\n") + 1, lastEnd(before));
  const after = text.slice(end, Math.max(end, limit));
  const stop = /\n|(?<!\b(?:Mr|Mrs|Ms|Dr|St|Prof))[.!?…]["”’)]*(?=\s|$)/.exec(after);
  const to = stop ? end + stop.index + (stop[0] === "\n" ? 0 : stop[0].length) : end + after.length;
  return trimSpan(text, from, to) ?? { start, end };
}

/** The word at a character, for ending a passage with, along with what closes the sentence after it. */
export function wordAt(text: string, at: number): { start: number; end: number } {
  const { start, end } = wholeWords(text, at, at + 1);
  const before = /(?:\p{L}+['’])+$/u.exec(text.slice(Math.max(0, start - 40), start))?.[0] ?? "";
  const after = /^(?:['’]\p{L}+)*(?:[.!?…]+|,(?=["”’]))*["”’)]*(?!\p{L})/u.exec(text.slice(end, end + 40))?.[0] ?? "";
  return { start: start - before.length, end: end + after.length };
}

/** Whether a passage goes as far as the last word on the page. */
export const reachesEnd = (text: string, end: number, pageEnd: number): boolean =>
  end <= pageEnd && !/[\p{L}\p{N}]/u.test(text.slice(end, pageEnd));

/** Where a passage would end if it carried on over the page to the end of its sentence, or null if it doesn't. */
export function restOfSentence(text: string, start: number, end: number, pageEnd: number): number | null {
  if (!reachesEnd(text, end, pageEnd)) return null;
  // From the last word, as a full stop that's been selected ends the sentence too.
  let from = end;
  while (from > start && /[.!?…"”’)]/.test(text[from - 1]!)) from--;
  const to = sentenceAround(text, start, from, text.length).end;
  return to > pageEnd ? to : null;
}

/** Where the last whole sentence ends. */
function lastEnd(text: string): number {
  const ends = [...text.matchAll(/(?<!\b(?:Mr|Mrs|Ms|Dr|St|Prof))[.!?…]["”’)]*\s+/g)];
  const last = ends.at(-1);
  return last ? last.index + last[0].length : 0;
}

/** Notes in the order their passages appear in the book. */
export function inBookOrder(notes: Note[]): Note[] {
  return [...notes].sort((a, b) => a.chapter - b.chapter || a.start - b.start || a.createdAt - b.createdAt);
}

/** The highlights of a note, in no particular order. */
export function highlightsOf(note: Note): Source[] {
  const { chapter, start, end, quote, color } = note;
  return quote ? [{ chapter, start, end, quote, ...(color && { color }) }, ...(note.more ?? [])] : [];
}

/** A note with these highlights in place of its own. There has to be at least one. */
export function withHighlights({ more: _, color: __, ...note }: Note, [first, ...more]: Source[]): Note {
  return { ...note, ...first, ...(more.length > 0 && { more }) };
}

/** Whether these are the same words in the book. */
export function sameWords(
  a: Pick<Source, "chapter" | "start" | "end">,
  b: Pick<Source, "chapter" | "start" | "end">,
): boolean {
  return a.chapter === b.chapter && a.start === b.start && a.end === b.end;
}

/** Everything a note says: its highlights and the reader's own words. */
export function wordsOf(note: Note): string {
  return [...highlightsOf(note).map((h) => h.quote), note.text].join("\n");
}

/** The highlight a click at this offset means: the shortest one covering it, which is also the one that shows. */
export function noteAt<T extends { start: number; end: number }>(highlights: T[], offset: number): T | undefined {
  return highlights
    .filter((note) => note.start <= offset && offset < note.end)
    .sort((a, b) => a.end - a.start - (b.end - b.start))[0];
}

/** Part of a chapter, as a chapter of its own. */
export function slice(chapter: Chapter, from: number, to: number): Chapter {
  const starts = blockStarts(chapter.blocks);
  return {
    title: chapter.title,
    blocks: chapter.blocks.flatMap((block, i) => {
      const start = Math.max(0, from - starts[i]!);
      const end = Math.min(block.text.length, to - starts[i]!);
      if (end <= start) return [];
      const marks = block.marks
        .map((m) => ({ ...m, start: Math.max(0, m.start - start), end: Math.min(end, m.end) - start }))
        .filter((m) => m.end > m.start);
      return [{ ...block, text: block.text.slice(start, end), marks }];
    }),
  };
}
