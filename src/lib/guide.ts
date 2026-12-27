import type { GuideAnswer, GuideRequest } from "./guide-schema";
import { blockStarts, chapterLength, chapterText } from "./text";
import type { Chapter, GuidePart, Place, Stamped } from "./types";

/**
 * The story guide, and the rules that keep it free of spoilers.
 *
 * The AI reads the book in order, a few pages at a time, and is never told which
 * book it is. It must back up every fact with the exact words that show it. This
 * file finds those words in the book, and the fact stays hidden until the reader
 * has reached them. A fact is thrown away if its words can't be found, or if it
 * uses a name the book hasn't mentioned by then.
 */

export interface Stretch {
  chapter: number;
  start: number;
  end: number;
}

const STRETCH_LENGTH = 6000;

/** Cuts the book into stretches of a few pages, always between paragraphs. */
export function stretchesOf(chapters: Chapter[]): Stretch[] {
  return chapters.flatMap((chapter, index) => {
    const starts = blockStarts(chapter.blocks);
    const length = chapterLength(chapter);
    const cuts = [0];
    starts.forEach((start, i) => {
      const end = starts[i + 1] ?? length;
      if (start > cuts.at(-1)! && end - cuts.at(-1)! > STRETCH_LENGTH) cuts.push(start);
    });
    // A short tail reads better with the stretch before it.
    if (cuts.length > 1 && length - cuts.at(-1)! < STRETCH_LENGTH / 4) cuts.pop();
    return cuts.map((start, i) => ({ chapter: index, start, end: cuts[i + 1] ?? length }));
  });
}

interface Entry {
  id: string;
  kind: "character" | "place";
  names: (Stamped & { chapter: number })[];
  facts: (Stamped & { chapter: number })[];
}

export interface GuideEntry extends Entry {
  /** The latest name the reader knows. */
  name: string;
  alsoKnownAs: string[];
}

export interface Guide {
  characters: GuideEntry[];
  places: GuideEntry[];
  /** Entries found to be the same, with where the reader learned it. */
  reveals: { chapter: number; at: number; from: string; into: string; entryId: string }[];
  /** What has happened in each chapter so far. */
  story: { chapter: number; text: string }[];
}

/** Everything the guide may show a reader whose marker is here. */
export function guideAt(parts: GuidePart[], marker: Place): Guide {
  const entries = new Map<string, Entry>();
  const movedTo = new Map<string, string>();
  const reveals: Guide["reveals"] = [];
  const story: Guide["story"] = [];
  const nameNow = (id: string) => entries.get(id)?.names.at(-1)?.text ?? "";

  for (const part of inOrder(parts)) {
    if (part.chapter > marker.chapter) break;
    const reached = (at: number) => part.chapter < marker.chapter || at <= marker.offset;

    for (const added of part.entries) {
      const names = added.names.filter((n) => reached(n.at)).map((n) => ({ ...n, chapter: part.chapter }));
      const facts = added.facts.filter((f) => reached(f.at)).map((f) => ({ ...f, chapter: part.chapter }));
      const id = movedTo.get(added.id) ?? added.id;
      const entry = entries.get(id);
      if (entry) {
        entry.names.push(...names);
        entry.facts.push(...facts);
      } else if (names.length > 0) {
        entries.set(id, { id, kind: added.kind, names, facts });
      }
    }

    for (const merge of part.merges.filter((m) => reached(m.at))) {
      const from = entries.get(movedTo.get(merge.from) ?? merge.from);
      const into = entries.get(movedTo.get(merge.into) ?? merge.into);
      if (!from || !into || from === into) continue;
      reveals.push({
        chapter: part.chapter,
        at: merge.at,
        from: nameNow(from.id),
        into: nameNow(into.id),
        entryId: into.id,
      });
      into.names.unshift(...from.names);
      into.facts = [...from.facts, ...into.facts].sort((a, b) => a.chapter - b.chapter || a.at - b.at);
      entries.delete(from.id);
      for (const [id, target] of movedTo) if (target === from.id) movedTo.set(id, into.id);
      movedTo.set(from.id, into.id);
    }

    if (part.summary && reached(part.end)) {
      const last = story.at(-1);
      if (last?.chapter === part.chapter) last.text += ` ${part.summary}`;
      else story.push({ chapter: part.chapter, text: part.summary });
    }
  }

  const all = [...entries.values()].map((entry) => {
    const name = nameNow(entry.id);
    return { ...entry, name, alsoKnownAs: [...new Set(entry.names.map((n) => n.text))].filter((n) => n !== name) };
  });
  // Whoever the story says most about comes first.
  const of = (kind: Entry["kind"]) =>
    all.filter((e) => e.kind === kind).sort((a, b) => b.facts.length - a.facts.length);
  return { characters: of("character"), places: of("place"), reveals, story };
}

const EVERYTHING: Place = { chapter: Infinity, offset: Infinity };

/** The entries worth reminding the AI of: those this passage may mention, and the latest few. */
export function knownFor(parts: GuidePart[], passage: string): GuideRequest["known"] {
  const { characters, places } = guideAt(parts, EVERYTHING);
  const words = wordsIn(passage);
  const latest = new Set(
    inOrder(parts)
      .flatMap((p) => p.entries.map((e) => e.id))
      .slice(-30),
  );
  return [...characters, ...places]
    .filter((e) => latest.has(e.id) || e.names.some((n) => capitals(n.text).some(({ word }) => words.has(word))))
    .slice(0, 400)
    .map((e) => ({ id: e.id, kind: e.kind, names: [e.name, ...e.alsoKnownAs] }));
}

/** Checks an answer against the book and stamps what survives. */
export function toPart(
  answer: GuideAnswer,
  stretch: Stretch & { index: number; bookId: string },
  chapters: Chapter[],
  parts: GuidePart[],
  tokens: GuidePart["tokens"],
): GuidePart {
  const { chapter, start, end } = stretch;
  const passage = chapterText(chapters[chapter]!).slice(start, end);
  const find = finder(passage);
  const readBefore = wordsIn(
    [...chapters.slice(0, chapter).map(chapterText), chapterText(chapters[chapter]!).slice(0, start)].join("\n"),
  );
  const bookNames = namesIn(chapters);
  /** Whether every name in some text has appeared in the book by this point in the passage. */
  const mentioned = (text: string, by: number) => {
    const here = wordsIn(passage.slice(0, by));
    // Any sentence opens with a capital, so there it only counts if the book uses the word as a name.
    return capitals(text).every(
      ({ word, opens }) => readBefore.has(word) || here.has(word) || (opens && !bookNames.has(word)),
    );
  };

  const everything = guideAt(parts, EVERYTHING);
  const known = [...everything.characters, ...everything.places];
  let count = Math.max(0, ...parts.flatMap((p) => p.entries.map((e) => Number(e.id.slice(1)))));
  const entries = new Map<string, GuidePart["entries"][number]>();

  for (const given of answer.entries) {
    const name = given.name.replace(/\s+/g, " ").trim();
    const facts: Stamped[] = [];
    for (const { fact, quote } of given.facts) {
      const at = find(quote)?.end;
      const text = fact.replace(/\s+/g, " ").trim();
      if (at !== undefined && text && mentioned(text, at)) facts.push({ text, at: start + at });
    }
    if (!name || facts.length === 0) continue;
    facts.sort((a, b) => a.at - b.at);

    const same = (names: string[]) => names.some((n) => n.toLowerCase() === name.toLowerCase());
    const match =
      known.find((e) => e.id === given.id) ??
      known.find((e) => e.kind === given.kind && same([e.name, ...e.alsoKnownAs])) ??
      [...entries.values()].find((e) => e.kind === given.kind && same(e.names.map((n) => n.text)));
    const id = match?.id ?? `e${++count}`;

    // A new name for someone already met can itself be the surprise, so it waits
    // for the last thing said about them here unless a fact's own words give it.
    const first = facts[0]!.at;
    const last = facts.at(-1)!.at;
    const shown = find(name, "first")?.end;
    const earliest = match ? last : first;
    const nameAt =
      shown !== undefined ? Math.max(earliest, start + shown) : mentioned(name, earliest - start) ? earliest : end;
    const isNew = !match || !same(match.names.map((n) => n.text));

    const entry = entries.get(id) ?? { id, kind: match?.kind ?? given.kind, names: [], facts: [] };
    if (isNew && mentioned(name, nameAt - start)) entry.names.push({ text: name, at: nameAt });
    entry.facts.push(...facts);
    if (match || entry.names.length > 0) entries.set(id, entry);
  }

  const ids = new Set(known.map((e) => e.id));
  const merges = answer.same.flatMap(({ first, second, quote }) => {
    const at = find(quote)?.end;
    if (at === undefined || first === second || !ids.has(first) || !ids.has(second)) return [];
    // Keep the entry met first, since its number is lower.
    const [into, from] = Number(first.slice(1)) < Number(second.slice(1)) ? [first, second] : [second, first];
    return [{ from, into, at: start + at }];
  });

  // Until the reveal, nothing this passage says about either of them may hint at it.
  for (const { from, into, at } of merges) {
    for (const entry of [entries.get(from), entries.get(into)]) {
      for (const stamped of entry ? [...entry.names, ...entry.facts] : []) stamped.at = Math.max(stamped.at, at);
    }
  }

  const summary = answer.summary.replace(/\s+/g, " ").trim();
  return {
    id: `${stretch.bookId}:${stretch.index}`,
    bookId: stretch.bookId,
    index: stretch.index,
    chapter,
    start,
    end,
    entries: [...entries.values()],
    merges,
    summary: mentioned(summary, passage.length) ? summary : "",
    tokens,
  };
}

/** What the guide has cost so far, in US dollars, at Claude Haiku 5.5's prices. */
export function costOf(parts: GuidePart[]): number {
  return parts.reduce((sum, p) => sum + (p.tokens.input * 0.1 + p.tokens.output * 0.5) / 1_000_000, 0);
}

function inOrder(parts: GuidePart[]): GuidePart[] {
  return [...parts].sort((a, b) => a.index - b.index);
}

const WORD = /[\p{L}\p{N}]+(?:[’'][\p{L}]+)*/gu;

/** Lower case, with any possessive ending removed. */
function plain(word: string): string {
  return word.toLowerCase().replace(/[’']s$/, "");
}

function wordsIn(text: string): Set<string> {
  // Books put invisible joiners inside words, and hyphens separate them.
  const words = new Set<string>();
  for (const [word] of text.replace(/[\u2060\u00ad\u200b]/g, "").matchAll(WORD)) words.add(plain(word));
  return words;
}

/** Capitalised words in some text, and whether each one opens a sentence. */
function capitals(text: string): { word: string; opens: boolean }[] {
  return [...text.matchAll(WORD)]
    .filter((match) => /^\p{Lu}/u.test(match[0]))
    .map((match) => ({
      word: plain(match[0]),
      opens: /(^|[.!?…:]["”’)]*\s+|["“‘(]|\n)$/.test(text.slice(Math.max(0, match.index - 8), match.index)),
    }));
}

const namesByBook = new WeakMap<Chapter[], Set<string>>();

/** Words the whole book mostly writes with a capital, even mid-sentence: its names. */
function namesIn(chapters: Chapter[]): Set<string> {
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
function finder(passage: string) {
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
