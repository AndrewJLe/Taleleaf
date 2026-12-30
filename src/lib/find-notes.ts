import { tagsOf } from "./note-tags";
import { fold } from "./search";
import { highlightsOf } from "./text";
import type { Note, NoteTag } from "./types";

/** Makes a check for whether any of some words hold what's being looked for. Accents, capitals and curly quotes don't matter. */
export function finder(query: string): (...texts: string[]) => boolean {
  const wanted = fold(query.trim().replace(/^#+/, "")).text;
  return (...texts) => !wanted || texts.some((t) => fold(t).text.includes(wanted));
}

/** Everything a note can be found by: its own words, its passages and its tags. */
export const wordsOf = (note: Note, tags: NoteTag[]): string[] => [
  note.text,
  ...highlightsOf(note).map((h) => h.quote),
  ...tagsOf(note.tags, tags).map((t) => t.name),
];

/** Cuts words up around what was looked for, which is every second piece. */
export function pieces(text: string, query: string): string[] {
  const wanted = fold(query.trim().replace(/^#+/, "")).text;
  if (!wanted) return [text];
  const { text: plain, from } = fold(text);
  const found: string[] = [];
  let done = 0;
  for (let at = plain.indexOf(wanted); at >= 0; at = plain.indexOf(wanted, at + wanted.length)) {
    const start = from[at]!;
    const end = from[at + wanted.length] ?? text.length;
    found.push(text.slice(done, start), text.slice(start, end));
    done = end;
  }
  return [...found, text.slice(done)];
}
