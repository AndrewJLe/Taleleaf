"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { useMemo } from "react";
import { db } from "./db";
import { type Guide, type GuideEntry, savedName } from "./guide";
import { fingerprint } from "./hash";
import { chapterText } from "./text";
import type { Chapter, Headline, LeafLook, Place } from "./types";

/**
 * How the reader has changed a character or place: the line under their name, the name itself, and how their leaf
 * looks. It's only for showing. An AI is always given the guide's own words, and whatever is saved about someone goes
 * by the guide's name for them, so any of it can be reset without losing anything.
 */

export const LONGEST_HEADLINE = 120;
export const LONGEST_NAME = 60;
/** More than this and they'd be too small to read on a leaf. */
export const LETTERS = 2;

const isFor = (headline: Headline, entry: GuideEntry) =>
  headline.kind === entry.kind && entry.names.some((n) => n.text === headline.name);

/** What a reader would count as letters, so that an accent or emoji is one. */
export function firstLetters(text: string): string {
  const all = [...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(text.trim())];
  return all
    .slice(0, LETTERS)
    .map((s) => s.segment)
    .join("");
}

const NAME_AFTER = /^ (\p{Lu}[\p{L}'-]*)/u;
const even = (text: string) => text.replace(/[\u2060\u00ad\u200b]/g, "").replace(/’/g, "'");

/** How often a word comes up, and which names come straight after it. */
interface After {
  times: number;
  next: Map<string, number>;
}

function wordsAfter(text: string, name: string): After {
  const next = new Map<string, number>();
  let times = 0;
  for (let at = text.indexOf(name); at >= 0; at = text.indexOf(name, at + name.length)) {
    const rest = text.slice(at + name.length, at + name.length + 40);
    if (/[\p{L}\p{N}]$/u.test(text.slice(Math.max(0, at - 1), at)) || /^[\p{L}\p{N}]/u.test(rest)) continue;
    times++;
    const word = NAME_AFTER.exec(rest)?.[1]?.replace(/'s$/, "");
    if (word) next.set(word, (next.get(word) ?? 0) + 1);
  }
  return { times, next };
}

const finished = new WeakMap<Chapter, { text: string; after: Map<string, After> }>();

function inChapter(chapter: Chapter, name: string): After {
  let known = finished.get(chapter);
  if (!known) finished.set(chapter, (known = { text: even(chapterText(chapter)), after: new Map() }));
  let after = known.after.get(name);
  if (!after) known.after.set(name, (after = wordsAfter(known.text, name)));
  return after;
}

/** Nearly every time, so that one odd sentence doesn't matter. */
const ALWAYS = 0.9;

/**
 * The rest of a name that was cut short, such as "Moon's Spawn" for "Moon's". It has to be what the book itself nearly
 * always says, as far as the reader has read. Null if there's nothing missing.
 */
export function wholeName(name: string, chapters: Chapter[], marker: Place): string | null {
  if (!/^\p{Lu}[\p{L}’'-]+$/u.test(name)) return null;
  const said = even(name);
  const now = chapters[marker.chapter];
  const read = chapters.slice(0, marker.chapter).map((c) => inChapter(c, said));
  if (now) read.push(wordsAfter(even(chapterText(now).slice(0, marker.offset)), said));
  let times = 0;
  const next = new Map<string, number>();
  for (const part of read) {
    times += part.times;
    for (const [word, n] of part.next) next.set(word, (next.get(word) ?? 0) + n);
  }
  const [word, most] = [...next].sort((a, b) => b[1] - a[1])[0] ?? ["", 0];
  return most >= 2 && most >= times * ALWAYS ? `${name} ${word}` : null;
}

/** The guide as the reader sees it. */
export function withHeadlines(guide: Guide, headlines: Headline[], chapters: Chapter[] = [], marker?: Place): Guide {
  const latest = [...headlines].sort((a, b) => b.changedAt - a.changedAt);
  const taken = new Set([...guide.characters, ...guide.places].flatMap((e) => e.names.map((n) => n.text)));
  const change = (entry: GuideEntry): GuideEntry => {
    const mine = latest.find((h) => isFor(h, entry));
    const isReal = entry.names.some((n) => n.real !== false && n.text === entry.name);
    const found = isReal && marker ? wholeName(entry.name, chapters, marker) : null;
    // Someone else may have it already.
    const whole = found && !taken.has(found) ? found : null;
    const name = mine?.called ?? whole ?? entry.name;
    if (!mine && !whole) return entry;
    return {
      ...entry,
      ...(mine?.text && { role: mine.text, headline: { guide: entry.role ?? "" } }),
      ...(mine?.leaf && { leaf: mine.leaf }),
      ...(mine?.called && { renamed: true as const }),
      ...(name !== entry.name && { name, guideName: entry.name }),
      alsoKnownAs: entry.alsoKnownAs.filter((n) => n !== name),
      // So that the whole name is known when it's come across in the book.
      ...(whole && { names: [...entry.names, { ...entry.names[0]!, text: whole, real: true }] }),
    };
  };
  return { ...guide, characters: guide.characters.map(change), places: guide.places.map(change) };
}

const NONE: Headline[] = [];

export function useHeadlines(guide: Guide, bookId: string, chapters: Chapter[], marker: Place): Guide {
  const saved = useLiveQuery(() => db.headlines.where("bookId").equals(bookId).toArray(), [bookId]) ?? NONE;
  return useMemo(() => withHeadlines(guide, saved, chapters, marker), [guide, saved, chapters, marker]);
}

const tidy = (text: string, most: number) => text.trim().replace(/\s+/g, " ").slice(0, most);

/** Changes some of how someone is shown. What's empty goes back to how the guide has it. */
async function change(bookId: string, entry: GuideEntry, changes: Partial<Pick<Headline, "text" | "called" | "leaf">>) {
  await db.transaction("rw", db.headlines, async () => {
    const old = (await db.headlines.where("bookId").equals(bookId).toArray())
      .filter((h) => isFor(h, entry))
      .sort((a, b) => b.changedAt - a.changedAt);
    const { text = "", called, leaf } = { ...old[0], ...changes };
    await db.headlines.bulkDelete(old.map((h) => h.id));
    if (!text && !called && !leaf) return;
    const { kind } = entry;
    const name = savedName(entry);
    await db.headlines.put({
      id: fingerprint(JSON.stringify([bookId, kind, name])),
      bookId,
      kind,
      name,
      text,
      ...(called && { called }),
      ...(leaf && { leaf }),
      changedAt: Date.now(),
    });
  });
}

/** Everything about how someone is shown that a reader can change. */
export interface Card {
  name: string;
  headline: string;
  leaf: LeafLook;
}

export const cardOf = (entry: GuideEntry): Card => ({
  name: entry.name,
  headline: entry.role ?? "",
  leaf: entry.leaf ?? {},
});

/** How the guide has it. */
export const usualCard = (entry: GuideEntry): Card => ({
  // A name that was only finished is still the guide's.
  name: entry.renamed ? savedName(entry) : entry.name,
  headline: entry.headline?.guide ?? entry.role ?? "",
  leaf: {},
});

/** What to keep of a headline: nothing if it's empty or what the guide says. */
const ownText = (entry: GuideEntry, text: string) => {
  const next = tidy(text, LONGEST_HEADLINE);
  return next === usualCard(entry).headline ? "" : next;
};
const ownName = (entry: GuideEntry, name: string) => {
  const next = tidy(name, LONGEST_NAME);
  return next && next !== savedName(entry) && next !== usualCard(entry).name ? next : undefined;
};
const ownLeaf = ({ shape, color, letters }: LeafLook): LeafLook | undefined => {
  const short = firstLetters(letters ?? "");
  const leaf = { ...(shape && { shape }), ...(color && { color }), ...(short && { letters: short }) };
  return Object.keys(leaf).length > 0 ? leaf : undefined;
};

/** Saves a headline. An empty one goes back to what the guide says. */
export const saveHeadline = (bookId: string, entry: GuideEntry, text: string) =>
  change(bookId, entry, { text: ownText(entry, text) });

/** Saves what the reader calls someone. An empty name goes back to the guide's. */
export const saveName = (bookId: string, entry: GuideEntry, name: string) =>
  change(bookId, entry, { called: ownName(entry, name) });

/** Saves how someone's leaf looks. Nothing at all goes back to the usual one. */
export const saveLeaf = (bookId: string, entry: GuideEntry, look: LeafLook) =>
  change(bookId, entry, { leaf: ownLeaf(look) });

export const saveCard = (bookId: string, entry: GuideEntry, { name, headline, leaf }: Card) =>
  change(bookId, entry, { called: ownName(entry, name), text: ownText(entry, headline), leaf: ownLeaf(leaf) });
