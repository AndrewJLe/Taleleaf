import type { Block, Chapter, Place } from "./types";

/** Where each block starts in its chapter. Blocks are joined by one line break. */
export function blockStarts(blocks: Block[]): number[] {
  let at = 0;
  return blocks.map((block) => {
    const start = at;
    at += block.text.length + 1;
    return start;
  });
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
