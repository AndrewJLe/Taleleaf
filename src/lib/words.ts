import { chapterText } from "./text";
import type { Chapter } from "./types";

export const WORD = /[\p{L}\p{N}]+(?:[’'][\p{L}]+)*/gu;

/** Lower case, with any possessive ending removed, and the same whichever apostrophe it's written with. */
export function plain(word: string): string {
  return word.toLowerCase().replace(/’/g, "'").replace(/'s$/, "");
}

export function wordsIn(text: string): Set<string> {
  // Books put invisible joiners inside words, and hyphens separate them.
  const words = new Set<string>();
  for (const [word] of text.replace(/[\u2060\u00ad\u200b]/g, "").matchAll(WORD)) words.add(plain(word));
  return words;
}

/** Capitalised words in some text, and whether each one opens a sentence. */
export function capitals(text: string): { word: string; opens: boolean }[] {
  return [...text.matchAll(WORD)]
    .filter((match) => /^\p{Lu}/u.test(match[0]))
    .map((match) => ({
      word: plain(match[0]),
      // The full stop in "Mr. Holmes" doesn't end a sentence.
      opens: /(^|(?<!\b(?:Mr|Mrs|Ms|Dr|St|Prof))[.!?…:]["”’)]*\s+|["“‘(]|\n)$/.test(
        text.slice(Math.max(0, match.index - 8), match.index),
      ),
    }));
}

const namesByBook = new WeakMap<Chapter[], Set<string>>();

/** Words the whole book mostly writes with a capital, even mid-sentence: its names. */
export function namesIn(chapters: Chapter[]): Set<string> {
  let names = namesByBook.get(chapters);
  if (!names) {
    const tally = new Map<string, number>();
    const add = (word: string, by: number) => tally.set(word, (tally.get(word) ?? 0) + by);
    for (const text of chapters.map(chapterText)) {
      for (const { word, opens } of capitals(text)) if (!opens) add(word, 1);
      for (const [word] of text.matchAll(WORD)) if (/^\p{Ll}/u.test(word)) add(plain(word), -1);
    }
    names = new Set([...tally].filter(([, count]) => count > 0).map(([word]) => word));
    namesByBook.set(chapters, names);
  }
  return names;
}

/** Finds words in a passage, forgiving differences in quote marks, dashes, spacing and case. */
export function finder(passage: string) {
  const { text, from } = simplify(passage);
  return (words: string, which: "first" | "last" = "last"): { start: number; end: number } | null => {
    const wanted = simplify(words).text.replace(/^[\s."'-]+|[\s."'-]+$/g, "");
    if (wanted.length < 3) return null;
    // If the words appear twice, the later place is the safe one.
    const at = which === "last" ? text.lastIndexOf(wanted) : text.indexOf(wanted);
    return at < 0 ? null : { start: from[at]!, end: from[at + wanted.length - 1]! + 1 };
  };
}

/** Text in a plain form, with the original position of each character. */
function simplify(source: string): { text: string; from: number[] } {
  let text = "";
  const from: number[] = [];
  for (let i = 0; i < source.length; i++) {
    let char = source[i]!;
    if (/[\u2060\u00ad\u200b\ufeff]/.test(char)) continue;
    if (/\s/.test(char)) char = " ";
    else if (/[‘’‛′]/.test(char)) char = "'";
    else if (/[“”„″]/.test(char)) char = '"';
    else if (/[‐‑‒–—―]/.test(char)) char = "-";
    if (char === " " && text.endsWith(" ")) continue;
    const lower = char.toLowerCase();
    text += lower.length === 1 ? lower : char;
    from.push(i);
  }
  return { text, from };
}

const FILLER = new Set(
  "a an and at by for from her his in into its my of on or our that the their this to who whose with your".split(" "),
);
/** Titles many people share, so they don't tell you who someone is. */
const TITLES = new Set(
  `baron baroness brother captain colonel commander corporal count countess doctor dr duchess duke emperor empress father
  general high judge king lady lieutenant lord madam madame major master miss mister mother mr mrs ms prince princess
  private professor queen saint sergeant sir sister st uncle aunt`.split(/\s+/),
);

/** The words in a real name that tell you who it is. */
export function nameWords(name: string): string[] {
  return capitals(name)
    .map(({ word }) => word)
    .filter((word) => !FILLER.has(word) && !TITLES.has(word));
}

/** Whether one name is only part of another, such as "Mortimer" of "Dr. James Mortimer". */
export function isPiece(short: string, full: string): boolean {
  const words = (name: string) =>
    name
      .toLowerCase()
      .replace(/’/g, "'")
      .split(/[\s-]+/)
      .filter(Boolean);
  const [some, all] = [words(short), words(full)];
  return some.length < all.length && some.every((word) => all.includes(word));
}

/** The titles in a name, such as "dr". */
export const titlesIn = (name: string): string[] => [...wordsIn(name)].filter((word) => TITLES.has(word));

/** Whether some text is nothing but a name, with no other words around it. */
export function only(text: string): boolean {
  const names = new Set(nameWords(text));
  return [...wordsIn(text)].every((word) => names.has(word) || TITLES.has(word) || FILLER.has(word));
}

/**
 * Whether some words may refer to someone. Any part of a real name will do, but a
 * description such as "the old woman" has to be there in full.
 */
export function refersTo(words: Set<string>, name: { text: string; real?: boolean }): boolean {
  if (name.real !== false) return nameWords(name.text).some((word) => words.has(word));
  const all = [...wordsIn(name.text)].filter((word) => !FILLER.has(word));
  return all.length > 0 && all.every((word) => words.has(word));
}
