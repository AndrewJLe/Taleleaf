import type { Guide, GuideEntry } from "./guide";
import { isNamed } from "./guide";
import { chapterText } from "./text";
import type { Chapter, Place } from "./types";
import { namesIn, nameWords, wordsIn } from "./words";

/**
 * What the People, Places and Story pages are made of. It all comes from what the guide may show at the
 * reader's marker, and from the text they've read, so nothing here can be a spoiler.
 */

/** How many people it takes before those barely mentioned are folded away. */
const MANY = 20;

export type Order = "most" | "recent" | "az" | "met";

export interface Cast extends GuideEntry {
  /** Where they were last seen, if that's somewhere the guide knows. */
  last: { place: string; chapter: number } | null;
  /** The chapters they come up in, in order. */
  chapters: number[];
  /** How much there is to them: what's known about them, and who they're connected to. */
  weight: number;
}

export interface Told {
  people: Cast[];
  places: Cast[];
  /** The chapters read so far that belong to the story. */
  chapters: { index: number; number: string; name: string; summary: string }[];
  /** How many are still to come. */
  ahead: number;
  /** The chapter the reader is in. */
  now: number;
}

export function tell(guide: Guide, chapters: Chapter[], marker: Place, names: string[]): Told {
  const find = comesUp(guide, chapters, marker);
  const cast = (entries: GuideEntry[]) =>
    entries.map((entry) => ({
      ...entry,
      chapters: find(entry),
      last: entry.seen.at(-1) ?? null,
      weight: entry.facts.length + linksOf(guide, entry.id).length,
    }));
  const people = cast(guide.characters);
  const places = cast(guide.places);

  const busy = new Set([...people, ...places].flatMap((e) => e.facts.map((f) => f.chapter)));
  for (const { chapter } of guide.story) busy.add(chapter);
  const split = names.map(splitName);
  // Title pages and dedications are left out. If nothing is numbered there's no telling, so all of it counts.
  const numbered = split.some((s) => s.number);
  const counts = (i: number) => !numbered || !!split[i]!.number || busy.has(i);
  const read = names.map((_, i) => i).filter((i) => i <= marker.chapter && counts(i));
  return {
    people,
    places,
    chapters: read.map((index) => ({
      index,
      ...split[index]!,
      summary: guide.story.find((s) => s.chapter === index)?.text ?? "",
    })),
    ahead: names.filter((_, i) => i > marker.chapter && counts(i)).length,
    now: marker.chapter,
  };
}

/** Takes "Chapter IV: The Storm" apart. A chapter that only has a number goes by its whole title. */
export function splitName(title: string): { number: string; name: string } {
  const [, number, name] =
    /^(?:Chapter|Part|Book|Volume|Section|Letter|Act|Scene|Canto|Stave) ([^:]+?)(?:: (.+))?$/.exec(title) ?? [];
  return { number: number ?? "", name: name ?? title };
}

/** "Chapter IV" for "Chapter IV: The Storm". A chapter without a number goes by its whole title. */
export const shortName = (title: string) => (splitName(title).number ? title.replace(/: .+$/, "") : title);

const wordsByChapter = new WeakMap<Chapter, Set<string>>();

/** Works out which of the chapters read so far mention someone, by name or in the guide. */
function comesUp(guide: Guide, chapters: Chapter[], marker: Place): (entry: GuideEntry) => number[] {
  const read = chapters.slice(0, marker.chapter + 1).map((chapter, i) => {
    if (i === marker.chapter) {
      const text = chapterText(chapter).slice(0, marker.offset);
      return { text, words: wordsIn(text) };
    }
    let words = wordsByChapter.get(chapter);
    if (!words) wordsByChapter.set(chapter, (words = wordsIn(chapterText(chapter))));
    return { text: null, words };
  });
  const bookNames = namesIn(chapters);
  const partsOf = (entry: GuideEntry) =>
    new Set(entry.names.filter((n) => n.real !== false).flatMap((n) => nameWords(n.text)));
  // A family name can't tell its members apart.
  const shared = new Map<string, number>();
  for (const entry of [...guide.characters, ...guide.places]) {
    for (const word of partsOf(entry)) shared.set(word, (shared.get(word) ?? 0) + 1);
  }
  return (entry) => {
    const own = [...partsOf(entry)].filter((word) => shared.get(word) === 1 && bookNames.has(word));
    const full = entry.names.filter((n) => n.real !== false).map((n) => n.text);
    const found = new Set([...entry.facts.map((f) => f.chapter), ...entry.deeds.keys(), entry.names[0]!.chapter]);
    // Before then, the same name belonged to someone else.
    const known = Math.min(...entry.names.map((n) => n.chapter), ...found);
    read.forEach(({ text, words }, i) => {
      if (i < known || found.has(i)) return;
      const named =
        own.length > 0
          ? own.some((w) => words.has(w))
          : full.some((n) => (text ?? chapterText(chapters[i]!)).includes(n));
      if (named) found.add(i);
    });
    return [...found].sort((a, b) => a - b);
  };
}

const FIRST = /^(the|an?|old|young|sir|lady|lord|father|mother) /i;
const FORMAL = /^(mr|mrs|ms|miss|dr|captain|colonel|major|professor)\b\.? /i;

/**
 * The part of a name that someone would look under. That's a surname after "Dr." and the like, but not
 * after "Sir", which goes with a first name.
 */
export function sortName(name: string): string {
  let short = name;
  while (FIRST.test(short)) short = short.replace(FIRST, "");
  if (FORMAL.test(short)) short = short.replace(FORMAL, "").replace(/^\p{Lu}[\p{L}.]* (?=\p{Lu})/u, "");
  return short || name;
}

export function initial(entry: GuideEntry): string {
  return isNamed(entry) ? sortName(entry.name)[0]!.toUpperCase() : "?";
}

const last = (e: Cast) => e.chapters.at(-1) ?? 0;
const first = (e: Cast) => e.chapters[0] ?? 0;

const COMPARE: Record<Order, (a: Cast, b: Cast) => number> = {
  most: (a, b) => b.weight - a.weight || b.chapters.length - a.chapters.length,
  recent: (a, b) => last(b) - last(a) || b.weight - a.weight,
  az: (a, b) => sortName(a.name).localeCompare(sortName(b.name)),
  met: (a, b) => first(a) - first(b),
};

export interface Group {
  /** Empty if it needs no heading. */
  name: string;
  /** Whether to start with it folded. */
  shut?: boolean;
  items: Cast[];
}

/** Puts people or places in order, in groups where that helps. */
export function arrange(items: Cast[], order: Order, now: number): Group[] {
  const sorted = [...items].sort(COMPARE[order]);
  const groups = (list: [name: string, test: (e: Cast) => boolean, shut?: boolean][]) =>
    list.map(([name, test, shut]) => ({ name, shut, items: sorted.filter(test) })).filter((g) => g.items.length > 0);
  if (order === "recent") {
    const near = now > 8 ? now - 5 : now;
    return groups([
      ["In this chapter", (e) => last(e) === now],
      ["In the five chapters before", (e) => last(e) < now && last(e) >= near],
      [now > 8 ? "Longer ago" : "Earlier", (e) => last(e) < near],
    ]);
  }
  if (order === "most" && sorted.length > MANY) {
    return groups([
      ["", (e) => e.weight > 1],
      ["Barely mentioned", (e) => e.weight <= 1, true],
    ]);
  }
  return [{ name: "", items: sorted }];
}

export interface Link {
  id: string;
  /** What they are to the person whose page it's on. */
  how: string;
  /** What they were earlier, if that has changed. */
  before: { how: string; chapter: number } | null;
}

/** Everyone connected to someone, in the order the reader found out. */
export function linksOf(guide: Guide, id: string): Link[] {
  const links = new Map<string, Link & { since: number }>();
  for (const { a, b, ofA, ofB, chapter } of guide.ties) {
    if (a !== id && b !== id) continue;
    const [other, how] = a === id ? [b, ofB] : [a, ofA];
    const old = links.get(other);
    if (old?.how === how) continue;
    links.set(other, {
      id: other,
      how,
      since: chapter,
      before: old ? { how: old.how, chapter: old.since } : null,
    });
  }
  return [...links.values()];
}

/** Where a chapter happens, busiest first: the places people were seen, then any others it tells of. */
export function placesIn(told: Told, chapter: number): { places: Cast[]; main: Cast | null } {
  const seen = told.people.flatMap((p) => p.seen.filter((s) => s.chapter === chapter).map((s) => s.place));
  const times = (p: Cast) => seen.filter((id) => id === p.id).length;
  const places = told.places
    .filter((p) => times(p) > 0 || p.facts.some((f) => f.chapter === chapter))
    .sort((a, b) => times(b) - times(a));
  return { places, main: places[0] && times(places[0]) > 0 ? places[0] : null };
}

/** Who was last seen somewhere. The dead aren't anywhere. */
export const crowdAt = (told: Told, place: string) =>
  told.people.filter((p) => p.last?.place === place && p.died === undefined);

/** Who or what an entry is. Guides that don't keep that say the first thing the reader learned instead. */
export const roleOf = (entry: GuideEntry) => entry.role ?? entry.facts[0]?.text ?? "";

/** What someone does in a chapter. */
export const deedOf = (entry: GuideEntry, chapter: number) =>
  entry.deeds.get(chapter) ?? entry.facts.findLast((f) => f.chapter === chapter)?.text ?? "";
