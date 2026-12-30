import { trimSpan } from "./text";

/** Where a sentence ends. A title such as "Dr." doesn't end one. */
const END = /(?<!\b(?:Mr|Mrs|Ms|Dr|St|Prof|Rev|Capt|Col|No))[.!?…]+["”’)]*(?=\s)|\n/g;

/** A chapter's sentences in order, from the one a place is in. */
export function sentencesFrom(text: string, offset: number): { start: number; end: number }[] {
  const all: { start: number; end: number }[] = [];
  let start = 0;
  const add = (end: number) => {
    const span = trimSpan(text, start, end);
    // Marks between scenes, such as "* * *", have nothing to say.
    if (span && span.end > offset && /[\p{L}\p{N}]/u.test(text.slice(span.start, span.end))) all.push(span);
    start = end;
  };
  for (const match of text.matchAll(END)) add(match.index + match[0].length);
  add(text.length);
  return all;
}
