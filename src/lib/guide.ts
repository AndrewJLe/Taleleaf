import { newId } from "./browser";
import type { GuideAnswer, GuideRequest, SameRequest } from "./guide-schema";
import { blockStarts, chapterLength, chapterText, wordsOf } from "./text";
import type { Chapter, GuidePart, Named, Note, Place, Stamped, Tokens } from "./types";
import { capitals, finder, nameWords, namesIn, refersTo, wordsIn } from "./words";

/**
 * The story guide, and the rules that keep it free of spoilers.
 *
 * The AI reads the book in order, a few pages at a time, and is never told which
 * book it is. It must back up every fact with the exact words that show it. This
 * file finds those words in the book, and the fact stays hidden until the reader
 * has reached them. A fact is thrown away if its words can't be found, or if it
 * uses a name the book hasn't mentioned by then.
 *
 * Mixing two people up is worse than listing one twice. So only a real name finds
 * someone again by itself. Anything else that would treat two entries as one is a
 * Join, which needs proof from the book and a second opinion. See draft and settle.
 */

/** Raise this when guides should be made differently. Older ones are then replaced by themselves. */
export const GUIDE_VERSION = 2;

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
  names: (Named & { chapter: number })[];
  facts: (Stamped & { chapter: number })[];
}

export interface GuideEntry extends Entry {
  /** The latest real name the reader knows, or failing that a description. */
  name: string;
  alsoKnownAs: string[];
}

export interface Guide {
  characters: GuideEntry[];
  places: GuideEntry[];
  /** Entries found to be the same, with where the reader learned it. */
  reveals: { chapter: number; at: number; from: string; into: string; entryId: string }[];
  /** What has happened in each chapter so far. */
  story: { chapter: number; text: string; pieces: { text: string; at: number }[] }[];
}

/** Everything the guide may show a reader whose marker is here. */
export function guideAt(parts: GuidePart[], marker: Place): Guide {
  const entries = new Map<string, Entry>();
  const movedTo = new Map<string, string>();
  const reveals: Guide["reveals"] = [];
  const story: Guide["story"] = [];
  const nameNow = (id: string) => {
    const names = entries.get(id)?.names ?? [];
    return (names.findLast((n) => n.real !== false) ?? names.at(-1))?.text ?? "";
  };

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
      const piece = { text: part.summary, at: part.end };
      if (last?.chapter === part.chapter) {
        last.text += ` ${part.summary}`;
        last.pieces.push(piece);
      } else {
        story.push({ chapter: part.chapter, text: part.summary, pieces: [piece] });
      }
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

/** The words in a chapter that back up a fact. For older guides, the sentence those words ended in. */
export function proofOf({ at, proof }: Stamped, text: string): { start: number; end: number } {
  if (proof) return proof;
  const before = text.slice(Math.max(0, at - 300), at);
  // The last place a sentence or a line begins, with a few words left to show.
  const breaks = [...before.matchAll(/[.!?][”’"]?\s+|\n/g)].map((m) => m.index + m[0].length);
  const start = breaks.filter((b) => b < before.length - 12).at(-1) ?? 0;
  return { start: at - before.length + start, end: at };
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
  const chapter = inOrder(parts).at(-1)?.chapter;
  return [...characters, ...places]
    .filter((e) => latest.has(e.id) || e.names.some((n) => refersTo(words, n)))
    .slice(0, 400)
    .map((e) => {
      const known = { id: e.id, kind: e.kind, names: [e.name, ...e.alsoKnownAs] };
      const last = e.facts.at(-1);
      if (isNamed(e) || !last) return known;
      return {
        ...known,
        seen: `Last seen ${last.chapter === chapter ? "recently" : "in an earlier chapter"}: ${last.text}`,
      };
    });
}

function isNamed(entry: Entry): boolean {
  return entry.names.some((n) => n.real !== false);
}

/** Two entries that the AI takes for the same person or place, and why. */
export interface Join {
  from: string;
  into: string;
  /** The end of the last line that shows it. */
  at: number;
  /** What to ask for a second opinion. It holds nothing past that line. */
  question: SameRequest;
}

/**
 * Checks an answer against the book and stamps what survives. Any joins still
 * need a second opinion: pass those that hold up to `settle`.
 */
export function draft(
  answer: GuideAnswer,
  stretch: Stretch & { index: number; bookId: string },
  chapters: Chapter[],
  parts: GuidePart[],
  tokens: Tokens,
): { part: GuidePart; joins: Join[] } {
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
  const known: GuideEntry[] = [...everything.characters, ...everything.places];
  const before = inOrder(parts).at(-1);
  /** Whether someone was around in the stretch just before this one, so this may be the same scene. */
  const isRecent = (entry: Entry) => {
    const last = entry.facts.at(-1);
    return !!last && !!before && last.chapter === before.chapter && last.at >= before.start;
  };

  let count = Math.max(0, ...parts.flatMap((p) => p.entries.map((e) => Number(e.id.slice(1)))));
  const entries = new Map<string, GuidePart["entries"][number]>();
  /** What the AI called each new entry, and the id it got here. */
  const newIds = new Map<string, string>();
  const claims: { first: string; second: string; quotes: string[] }[] = [];

  for (const given of answer.entries) {
    const name = given.name.replace(/\s+/g, " ").trim();
    const facts: Stamped[] = [];
    for (const { fact, quote } of given.facts) {
      const found = find(quote);
      const at = found?.end;
      const text = fact.replace(/\s+/g, " ").trim();
      if (at !== undefined && text && mentioned(text, at)) {
        facts.push({ text, at: start + at, proof: { start: start + found!.start, end: start + at } });
      }
    }
    if (!name || facts.length === 0) continue;
    facts.sort((a, b) => a.at - b.at);

    // If the AI and the book disagree on whether it's a name, treat it as a description.
    const same = (n: Named) => n.text.toLowerCase() === name.toLowerCase();
    const isKnown = known.some((e) => e.names.some((n) => n.real !== false && same(n)));
    const real = given.named && (isKnown || nameWords(name).some((word) => bookNames.has(word)));
    const sameName = (n: Named) => real && n.real !== false && same(n);

    const claimed = known.find((e) => e.id === given.id);
    const own = real ? new Set(nameWords(name)) : null;
    const certain =
      claimed &&
      (own
        ? claimed.names.some((n) => n.real !== false && nameWords(n.text).some((w) => own.has(w)))
        : isRecent(claimed));
    const match =
      (certain ? claimed : undefined) ??
      known.find((e) => e.kind === given.kind && e.names.some(sameName)) ??
      [...entries.values()].find((e) => e.kind === given.kind && e.names.some(sameName));
    const id = match?.id ?? `e${++count}`;
    if (!claimed) newIds.set(given.id, newIds.get(given.id) ?? id);
    else if (id !== claimed.id) claims.push({ first: claimed.id, second: id, quotes: given.facts.map((f) => f.quote) });

    // A new name for someone already met can itself be the surprise, so it waits
    // for the last thing said about them here unless a fact's own words give it.
    const first = facts[0]!.at;
    const last = facts.at(-1)!.at;
    const shown = find(name, "first")?.end;
    const earliest = match ? last : first;
    const nameAt =
      shown !== undefined ? Math.max(earliest, start + shown) : mentioned(name, earliest - start) ? earliest : end;
    // Someone who has a name doesn't also need every description of them.
    const isNew = !match || (real && !match.names.some(same));

    const entry = entries.get(id) ?? { id, kind: match?.kind ?? given.kind, names: [], facts: [] };
    if (isNew && mentioned(name, nameAt - start)) entry.names.push({ text: name, at: nameAt, real });
    entry.facts.push(...facts);
    if (match || entry.names.length > 0) entries.set(id, entry);
  }

  const joins: Join[] = [];
  const about = (id: string) => {
    const old = known.find((e) => e.id === id);
    const now = entries.get(id);
    const kind = old?.kind ?? now?.kind;
    const name = old?.name ?? now?.names.at(-1)?.text;
    return kind && name ? { kind, name, facts: old?.facts.slice(-8).map((f) => f.text) ?? [] } : null;
  };
  for (const claim of [...answer.same, ...claims]) {
    const first = newIds.get(claim.first) ?? claim.first;
    const second = newIds.get(claim.second) ?? claim.second;
    const [a, b] = [about(first), about(second)];
    if (first === second || !a || !b || a.kind !== b.kind) continue;
    if (joins.some((j) => [j.from, j.into].includes(first) && [j.from, j.into].includes(second))) continue;
    const lines = claim.quotes.slice(0, 8).flatMap((quote) => find(quote) ?? []);
    if (lines.length === 0) continue;
    const at = Math.max(...lines.map((l) => l.end));
    const opening = Math.max(0, Math.min(at - 3000, Math.min(...lines.map((l) => l.start)) - 500));
    // Keep the entry met first, since its number is lower.
    const [into, from] = Number(first.slice(1)) < Number(second.slice(1)) ? [first, second] : [second, first];
    joins.push({
      from,
      into,
      at: start + at,
      question: {
        first: { name: a.name, facts: a.facts },
        second: { name: b.name, facts: b.facts },
        text: passage.slice(opening, at),
        lines: lines.map((l) => passage.slice(l.start, l.end)),
      },
    });
  }

  const summary = answer.summary.replace(/\s+/g, " ").trim();
  return {
    joins,
    part: {
      id: newId(),
      prev: inOrder(parts).at(-1)?.id ?? null,
      bookId: stretch.bookId,
      version: GUIDE_VERSION,
      index: stretch.index,
      chapter,
      start,
      end,
      entries: [...entries.values()],
      merges: [],
      summary: mentioned(summary, passage.length) ? summary : "",
      tokens,
    },
  };
}

/** Adds the joins that have been proven. */
export function settle(part: GuidePart, proven: Join[]): GuidePart {
  const merges = proven.map(({ from, into, at }) => ({ from, into, at }));
  // Until the reveal, nothing this stretch says about either of them may hint at it.
  const until = (id: string) => Math.max(0, ...merges.filter((m) => m.from === id || m.into === id).map((m) => m.at));
  const entries = part.entries.map((entry) => {
    const wait = <T extends Stamped>(stamped: T): T => ({ ...stamped, at: Math.max(stamped.at, until(entry.id)) });
    return { ...entry, names: entry.names.map(wait), facts: entry.facts.map(wait) };
  });
  return { ...part, merges, entries };
}

/** Whether a note uses one of an entry's names in full, or may refer to them at all. */
export function mentions(note: Note, entry: GuideEntry, match: "full" | "any"): boolean {
  const said = wordsOf(note);
  if (match === "any") return entry.names.some((name) => refersTo(wordsIn(said), name));
  const simple = (text: string) =>
    ` ${text
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim()} `;
  return [entry.name, ...entry.alsoKnownAs].some((name) => simple(said).includes(simple(name)));
}

/** What some requests cost, in US dollars. */
export function costOf(parts: { tokens: Tokens }[]): number {
  // Early guides only counted tokens. They were all made by Claude, at these prices.
  return parts.reduce((sum, { tokens: t }) => sum + (t.cost ?? (t.input * 0.1 + t.output * 0.5) / 1_000_000), 0);
}

function inOrder(parts: GuidePart[]): GuidePart[] {
  return [...parts].sort((a, b) => a.index - b.index);
}
