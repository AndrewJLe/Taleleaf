import type { Guide, GuideEntry } from "./guide";
import { nameWords, only, titlesIn, WORD, wordsIn } from "./words";

/**
 * Works out who a name in the text belongs to. It only knows the people and places that the guide may show at
 * the reader's marker, by the names the reader has seen, so it can't give anything away.
 */

/** Longer than this and it isn't just a name. */
const LONGEST = 6;

const everyone = (guide: Guide) => [...guide.characters, ...guide.places];

/** Everyone some selected words could be the name of. Usually that's one, but a family shares its surname. */
export function namedBy(guide: Guide, quote: string): GuideEntry[] {
  const said = [...wordsIn(quote)];
  if (said.length === 0 || said.length > LONGEST) return [];
  const same = (name: string) => {
    const words = [...wordsIn(name)];
    return words.length === said.length && words.every((w, i) => w === said[i]);
  };
  const exact = everyone(guide).filter((e) => e.names.some((n) => same(n.text)));
  if (exact.length > 0) return exact;

  // Part of a name, such as "Mortimer" or "Dr. Mortimer" for Dr. James Mortimer.
  const own = nameWords(quote);
  if (own.length === 0 || !only(quote)) return [];
  const titles = titlesIn(quote);
  return everyone(guide).filter((e) =>
    e.names.some((n) => {
      if (n.real === false) return false;
      const has = new Set(nameWords(n.text));
      const theirs = titlesIn(n.text);
      // "Miss Stapleton" isn't Mr. Stapleton.
      return own.every((w) => has.has(w)) && (titles.length === 0 || theirs.length === 0 || titles[0] === theirs[0]);
    }),
  );
}

/** Whether a word is part of a name, rather than only next to one. */
const ofName = (word: string) => nameWords(word).length > 0 || titlesIn(word).length > 0;

/** Whether one word carries on the name before it, rather than starting another: "Usher" in "House of Usher". */
const goesOn = (before: string, between: string, word: string) =>
  (ofName(word) || /^(of|the)$/.test(word)) &&
  // A full stop is only part of a name after a title or an initial.
  (/^[^\S\n]+$|^-$/.test(between) ||
    (/^\.[^\S\n]*$/.test(between) && (titlesIn(before).length > 0 || before.length === 1)));

/** The name around a character of some text, with everyone it could belong to. It has to be written as a name is. */
export function nameAt(
  guide: Guide,
  text: string,
  offset: number,
): { start: number; end: number; entries: GuideEntry[] } | null {
  // No name reaches further than this.
  const from = Math.max(0, offset - 150);
  const words = [...text.slice(from, offset + 150).matchAll(WORD)].map((m) => ({
    text: m[0],
    start: from + m.index,
    end: from + m.index + m[0].length,
  }));
  const at = words.findIndex((w) => w.start <= offset && offset < w.end);
  if (at < 0 || !/^\p{Lu}/u.test(words[at]!.text)) return null;
  // The most words first, as "Baskerville Hall" isn't a Baskerville.
  for (let count = LONGEST; count > 0; count--) {
    for (let i = Math.max(0, at - count + 1); i <= at && i + count <= words.length; i++) {
      const [first, last] = [words[i]!, words[i + count - 1]!];
      if (!/^\p{Lu}/u.test(first.text) || !ofName(first.text) || !ofName(last.text)) continue;
      const run = words.slice(i, i + count);
      if (!run.every((w, k) => k === 0 || goesOn(run[k - 1]!.text, text.slice(run[k - 1]!.end, w.start), w.text)))
        continue;
      const entries = namedBy(guide, text.slice(first.start, last.end));
      if (entries.length > 0) return { start: first.start, end: last.end, entries };
    }
  }
  return null;
}

/** The people and places some text names, in the guide's order, which puts whoever matters most first. */
export function namesOn(guide: Guide, text: string): GuideEntry[] {
  const all = everyone(guide);
  const real = (e: GuideEntry) => new Set(e.names.filter((n) => n.real !== false).flatMap((n) => nameWords(n.text)));
  const shared = new Map<string, number>();
  for (const e of all) for (const word of real(e)) shared.set(word, (shared.get(word) ?? 0) + 1);
  const words = wordsIn(text);
  const simple = (s: string) => ` ${[...s.toLowerCase().matchAll(/[\p{L}\p{N}]+/gu)].join(" ")} `;
  const line = simple(text);
  return all.filter(
    (e) =>
      // A family name alone doesn't say which of them it is.
      [...real(e)].some((word) => shared.get(word) === 1 && words.has(word)) ||
      e.names.some((n) => line.includes(simple(n.text))),
  );
}
