import { storyChapters } from "./chapter-names";
import type { Guide, GuideEntry } from "./guide";
import { isNamed, proofOf } from "./guide";
import { chapterLength, chapterText } from "./text";
import type { Chapter, Folder, Place } from "./types";
import { namesIn, nameWords, plain, WORD, wordsIn } from "./words";

/**
 * What the People, Places and Story pages are made of. It all comes from what the guide may show at the
 * reader's marker, and from the text they've read, so nothing here can be a spoiler.
 */

/** How many people it takes before those barely mentioned are folded away. */
const MANY = 20;

/** "mine" is the reader's own folders. See folders.ts. */
export type Order = "mentioned" | "recent" | "az" | "met" | "mine";

export interface Cast extends GuideEntry {
  /** Where they were last seen, if that's somewhere the guide knows. */
  last: { place: string; chapter: number } | null;
  /** The chapters they come up in, in order. */
  chapters: number[];
  /** How many times they're named in what's been read. */
  mentions: number;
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
      ...find(entry),
      last: entry.seen.at(-1) ?? null,
      weight: entry.facts.length + linksOf(guide, entry.id).length,
    }));
  const people = cast(guide.characters);
  const places = cast(guide.places);

  const split = names.map(splitName);
  const counts = storyChapters(
    chapters.map((c) => c.title),
    chapters.map(chapterLength),
  );
  const read = names.map((_, i) => i).filter((i) => i <= marker.chapter && counts[i]);
  return {
    people,
    places,
    chapters: read.map((index) => ({
      index,
      ...split[index]!,
      summary: guide.story.find((s) => s.chapter === index)?.text ?? "",
    })),
    ahead: names.filter((_, i) => i > marker.chapter && counts[i]).length,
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

const tokensByChapter = new WeakMap<Chapter, string[]>();
const tokensOf = (text: string) => [...text.replace(/[\u2060\u00ad\u200b]/g, "").matchAll(WORD)].map(([w]) => plain(w));

/**
 * Works out which of the chapters read so far mention someone, by name or in the guide, and how many times they're
 * named in them.
 */
function comesUp(
  guide: Guide,
  chapters: Chapter[],
  marker: Place,
): (entry: GuideEntry) => Pick<Cast, "chapters" | "mentions"> {
  const read = chapters.slice(0, marker.chapter + 1).map((chapter, i) => {
    if (i === marker.chapter) {
      const text = chapterText(chapter).slice(0, marker.offset);
      return { text, words: wordsIn(text), tokens: tokensOf(text) };
    }
    let words = wordsByChapter.get(chapter);
    if (!words) wordsByChapter.set(chapter, (words = wordsIn(chapterText(chapter))));
    let tokens = tokensByChapter.get(chapter);
    if (!tokens) tokensByChapter.set(chapter, (tokens = tokensOf(chapterText(chapter))));
    return { text: null, words, tokens };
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
    // A description, such as "the man in the cab", is only counted where it's written out in full.
    const names =
      own.length > 0 ? own.map((w) => [w]) : entry.names.map((n) => tokensOf(n.text)).filter((n) => n.length);
    const mentions = [...found].reduce((sum, i) => sum + timesIn(read[i]?.tokens ?? [], names), 0);
    return { chapters: [...found].sort((a, b) => a - b), mentions };
  };
}

/** How often any of some names comes up. Parts of one name next to each other, such as "James Mortimer", are once. */
function timesIn(tokens: string[], names: string[][]): number {
  const starts = new Map<string, string[][]>();
  for (const name of names) starts.set(name[0]!, [...(starts.get(name[0]!) ?? []), name]);
  let times = 0;
  let end = -1;
  tokens.forEach((token, i) => {
    const name = starts.get(token)?.find((n) => n.every((word, k) => tokens[i + k] === word));
    if (!name) return;
    if (i > end) times++;
    end = i + name.length;
  });
  return times;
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
  if (entry.leaf?.letters) return entry.leaf.letters;
  return isNamed(entry) || entry.renamed ? sortName(entry.name)[0]!.toUpperCase() : "?";
}

/** The last chapter someone was seen in: somewhere the guide knows, or doing something. Null if they never were. */
export function lastSeen(e: Cast): number | null {
  const seen = [...(e.last ? [e.last.chapter] : []), ...e.deeds.keys()];
  return seen.length > 0 ? Math.max(...seen) : null;
}

/** The last chapter someone or somewhere came up in at all. */
export const lastNamed = (e: Cast) => e.chapters.at(-1) ?? 0;

const first = (e: Cast) => e.chapters[0] ?? 0;

const COMPARE: Record<Order, (a: Cast, b: Cast) => number> = {
  mentioned: (a, b) => b.mentions - a.mentions || b.weight - a.weight,
  recent: (a, b) => b.weight - a.weight,
  az: (a, b) => sortName(a.name).localeCompare(sortName(b.name)),
  met: (a, b) => first(a) - first(b),
  mine: (a, b) => sortName(a.name).localeCompare(sortName(b.name)),
};

/** Named once or twice, with next to nothing said about them. */
const barely = (e: Cast) => e.mentions < 3 && e.weight <= 1;

export interface Group {
  /** Empty if it needs no heading. */
  name: string;
  /** The chapter it's for, if it's for one. */
  chapter?: number;
  /** Whether to start with it folded. */
  shut?: boolean;
  items: Cast[];
}

/** Puts people or places in order, in groups where that helps. */
export function arrange(items: Cast[], order: Order): Group[] {
  const sorted = [...items].sort(COMPARE[order]);
  const groups = (list: [name: string, test: (e: Cast) => boolean, shut?: boolean][]) =>
    list.map(([name, test, shut]) => ({ name, shut, items: sorted.filter(test) })).filter((g) => g.items.length > 0);
  if (order === "recent") {
    // Under the chapter each was last seen in, the latest first. Someone who has only been talked about hasn't been
    // seen, but places aren't seen doing anything, and nor are people in a guide that doesn't say who was where.
    const known = items.some((e) => lastSeen(e) !== null);
    const at = (e: Cast) => (known ? lastSeen(e) : lastNamed(e));
    const chapters = [...new Set(sorted.map(at))].filter((c) => c !== null).sort((a, b) => b - a);
    const unseen = sorted.filter((e) => at(e) === null);
    return [
      ...chapters.map((chapter) => ({ name: "", chapter, items: sorted.filter((e) => at(e) === chapter) })),
      ...(unseen.length > 0 ? [{ name: "Only heard about", items: unseen }] : []),
    ];
  }
  if (order === "mentioned" && sorted.length > MANY) {
    return groups([
      ["", (e) => !barely(e)],
      ["Barely mentioned", barely, true],
    ]);
  }
  return [{ name: "", items: sorted }];
}

/** Who's in which folder, in the order the reader put them, and who isn't in any. */
export function inFolders(items: Cast[], folders: Folder[]): { filed: Map<string, Cast[]>; loose: Cast[] } {
  const left = new Set(items);
  const filed = new Map<string, Cast[]>();
  for (const folder of folders) {
    const inside: Cast[] = [];
    for (const name of folder.items) {
      const entry = [...left].find((e) => e.names.some((n) => n.text === name));
      if (!entry) continue;
      left.delete(entry);
      inside.push(entry);
    }
    filed.set(folder.id, inside);
  }
  return { filed, loose: [...left] };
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

/** Their headline: who or what they are. Empty if neither the guide nor the reader has written one. */
export const roleOf = (entry: GuideEntry) => entry.role ?? "";

/** What someone does in a chapter. */
export const deedOf = (entry: GuideEntry, chapter: number) =>
  entry.deeds.get(chapter) ?? entry.facts.findLast((f) => f.chapter === chapter)?.text ?? "";

/** Where someone or somewhere is first named, in what's been read. */
export function firstMention(
  entry: GuideEntry,
  chapters: Chapter[],
  marker: Place,
): { chapter: number; start: number; end: number } {
  // Before the chapter where the guide first has the name, it could belong to someone else.
  const chapter = Math.min(...entry.names.map((n) => n.chapter));
  const names = entry.names.filter((n) => n.chapter === chapter);
  const all = chapterText(chapters[chapter]!);
  const text = chapter === marker.chapter ? all.slice(0, marker.offset) : all;
  const spots = names
    .map((n) => ({ start: text.indexOf(n.text), end: text.indexOf(n.text) + n.text.length }))
    .filter((s) => s.start >= 0)
    .sort((a, b) => a.start - b.start || b.end - a.end);
  return { chapter, ...(spots[0] ?? proofOf(names[0]!, all)) };
}
