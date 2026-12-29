import type { Guide, GuideEntry } from "./guide";
import { nameWords, only, titlesIn, wordsIn } from "./words";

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
