import { storyStart } from "./chapter-names";
import { newId } from "./browser";
import type { GuideAnswer, GuideRequest, SameRequest } from "./guide-schema";
import { blockStarts, chapterLength, chapterText, wordsOf } from "./text";
import type { Chapter, GuideFacts, GuidePart, LeafLook, Named, Note, Place, Stamped, Tie, Tokens } from "./types";
import { capitals, finder, isPiece, nameWords, namesIn, refersTo, wordsIn } from "./words";

/**
 * The story guide, and the rules that keep it free of spoilers.
 *
 * The AI reads the book in order, a few pages at a time, and is never told which
 * book it is. It must back up every fact with the exact words that show it. This
 * file finds those words in the book, and the fact stays hidden until the reader
 * has reached them. A fact is thrown away if its words can't be found. If it uses a
 * name from further on, it waits until all that the AI read has been reached.
 *
 * Mixing two people up is worse than listing one twice. So only a real name finds
 * someone again by itself. Anything else that would treat two entries as one is a
 * Join, which needs proof from the book and a second opinion. See draft and settle.
 */

/** Raise this when guides should be made differently. Older ones are then replaced by themselves. */
export const GUIDE_VERSION = 2;

/** Pages that aren't part of the story, by what they're called and by what's on them. */
const MATTER =
  /^(cover|title ?page|half ?title|imprint|copyright( page| notice)?|colophon|uncopyright|dedication|(table of )?contents|acknowledge?ments?|index|bibliography|(the )?full project gutenberg.*|about the (authors?|publisher|type).*|(also|other books) by .*|praise for .*)$/i;
const SMALL_PRINT = /\bISBN\b|all rights reserved|project gutenberg(™|-tm)? licen[sc]e/i;

const starts = new WeakMap<Chapter[], number>();

/** The chapter the guide starts with: the prologue, or Chapter 1. */
export function guideStart(chapters: Chapter[]): number {
  let start = starts.get(chapters);
  if (start === undefined) {
    start = storyStart(
      chapters.map((c) => c.title),
      chapters.map(chapterLength),
    );
    starts.set(chapters, start);
  }
  return start;
}

/** Whether the AI should be asked about a stretch. Nobody should pay to have a copyright page read. */
export function isWorthReading(chapters: Chapter[], { chapter, start, end }: Stretch): boolean {
  if (chapter < guideStart(chapters)) return false;
  return isStory(chapters[chapter]!, chapterText(chapters[chapter]!).slice(start, end));
}

/** Whether some of a chapter is part of the story, going by its name and what's on it. */
export function isStory(chapter: Chapter, passage: string): boolean {
  return (
    passage.trim() !== "" &&
    !MATTER.test(chapter.title.trim()) &&
    !(chapterLength(chapter) < 4000 && SMALL_PRINT.test(passage))
  );
}

interface Span {
  start: number;
  end: number;
}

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

/** How far past the marker to ask about when a chapter is long, in characters. About 20 printed pages. */
const AT_ONCE = 30_000;

export interface Goal {
  /** How many stretches of the book will have been read. */
  count: number;
  /** The chapter that takes the guide to. */
  chapter: number;
  /** Whether that's all of the chapter. */
  whole: boolean;
}

/**
 * How far the reader is asked to let the guide follow them next: the end of the reader's chapter, or a little past
 * them if that's far off. Before the story begins, that's its first chapter.
 */
export function goalFor(stretches: Stretch[], marker: Place, start = 0): Goal {
  const { chapter, offset } = marker.chapter < start ? { chapter: start, offset: 0 } : marker;
  const within = (end: number) =>
    stretches.filter((s) => s.chapter < chapter || (s.chapter === chapter && s.start < end));
  const count = within(offset + AT_ONCE).length;
  return { count, chapter, whole: count === within(Infinity).length };
}

/** What a stretch usually takes, until a book has a few of its own to go by. */
const USUAL: Tokens = { input: 2300, output: 600 };

/** Roughly what it will cost to read some more stretches, in US dollars. */
export function estimate(parts: GuidePart[], count: number, [input, output]: [number, number]): number {
  const paid = parts.map((p) => p.tokens).filter((t) => t.input > 0);
  const usual = (key: "input" | "output") =>
    paid.length < 3 ? USUAL[key] : paid.reduce((sum, t) => sum + t[key], 0) / paid.length;
  return (count * (usual("input") * input + usual("output") * output)) / 1_000_000;
}

interface Entry {
  id: string;
  kind: "character" | "place";
  names: (Named & { chapter: number })[];
  facts: (Stamped & { chapter: number })[];
  /** Who or what this is, as far as the reader knows. */
  role?: string;
  /** What they do in each chapter, in a few words. */
  deeds: Map<number, string>;
  /** Where they've been, as ids of places. The last is where they were last seen. */
  seen: { place: string; chapter: number }[];
  /** The chapter in which the reader learned that they had died. */
  died?: number;
}

export interface GuideEntry extends Entry {
  /** The latest real name the reader knows, or failing that a description. It can be the reader's own. */
  name: string;
  /** What the guide calls them, if `name` is something else. Whatever is saved about them goes by this. */
  guideName?: string;
  /** Whether `name` is what the reader calls them. */
  renamed?: true;
  /** How the reader has made their leaf look. */
  leaf?: LeafLook;
  alsoKnownAs: string[];
  /** When `role` is what the reader has written, what the guide says instead. See headlines.ts. */
  headline?: { guide: string };
}

export interface Guide {
  characters: GuideEntry[];
  places: GuideEntry[];
  /** Entries found to be the same, with where the reader learned it. */
  reveals: { chapter: number; at: number; from: string; into: string; entryId: string }[];
  /** How people are connected, oldest first. The same two can have several, as things change. */
  ties: (Tie & { chapter: number })[];
  /** What has happened in each chapter so far. */
  story: { chapter: number; text: string; pieces: { text: string; at: number }[] }[];
}

/** Everything the guide may show a reader whose marker is here. */
export function guideAt(parts: GuidePart[], marker: Place): Guide {
  const entries = new Map<string, Entry>();
  const movedTo = new Map<string, string>();
  const reveals: Guide["reveals"] = [];
  const story: Guide["story"] = [];
  const ties: Guide["ties"] = [];
  const nameNow = (id: string) => {
    const names = entries.get(id)?.names ?? [];
    const real = names.filter((n) => n.real !== false).map((n) => n.text);
    // A shorter form of a name, such as "Rake", doesn't replace all of it.
    return real.length > 0
      ? real.reduce((name, next) => (isPiece(next, name) ? name : next))
      : (names.at(-1)?.text ?? "");
  };

  for (const part of inOrder(parts)) {
    if (part.chapter > marker.chapter) break;
    const reached = (at: number) => part.chapter < marker.chapter || at <= marker.offset;

    for (const added of part.entries) {
      const names = added.names.filter((n) => reached(n.at)).map((n) => ({ ...n, chapter: part.chapter }));
      const facts = added.facts.filter((f) => reached(f.at)).map((f) => ({ ...f, chapter: part.chapter }));
      const id = movedTo.get(added.id) ?? added.id;
      let entry = entries.get(id);
      if (entry) {
        entry.names.push(...names);
        entry.facts.push(...facts);
      } else if (names.length > 0) {
        entry = { id, kind: added.kind, names, facts, deeds: new Map(), seen: [] };
        entries.set(id, entry);
      }
      if (entry) describe(entry, added, part.chapter, reached);
    }
    for (const tie of part.ties ?? []) if (reached(tie.at)) ties.push({ ...tie, chapter: part.chapter });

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
      into.role ??= from.role;
      into.seen = [...from.seen, ...into.seen].sort((a, b) => a.chapter - b.chapter);
      into.died ??= from.died;
      into.deeds = new Map([...from.deeds, ...into.deeds]);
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

  const now = (id: string) => movedTo.get(id) ?? id;
  const all = [...entries.values()].map((entry) => {
    const name = nameNow(entry.id);
    const seen = entry.seen.map((s) => ({ ...s, place: now(s.place) }));
    return {
      ...entry,
      seen,
      name,
      alsoKnownAs: [...new Set(entry.names.map((n) => n.text))].filter((n) => n !== name),
    };
  });
  // Whoever the story says most about comes first.
  const of = (kind: Entry["kind"]) =>
    all.filter((e) => e.kind === kind).sort((a, b) => b.facts.length - a.facts.length);
  return {
    characters: of("character"),
    places: of("place"),
    reveals,
    ties: ties
      .map((tie) => ({ ...tie, a: now(tie.a), b: now(tie.b) }))
      .filter(({ a, b }) => a !== b && entries.has(a) && entries.has(b)),
    story,
  };
}

/** Adds what a stretch says about who someone is and what they're up to. The latest of each counts. */
function describe(
  entry: Entry,
  { role, deed, seen, died }: GuideFacts,
  chapter: number,
  reached: (at: number) => boolean,
) {
  if (role && reached(role.at)) entry.role = role.text;
  if (deed && reached(deed.at)) entry.deeds.set(chapter, deed.text);
  if (seen && reached(seen.at)) entry.seen.push({ place: seen.place, chapter });
  if (died !== undefined && reached(died)) entry.died ??= chapter;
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

/** Whether anyone has given their name, rather than only a description. */
export function isNamed(entry: Pick<Entry, "names">): boolean {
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

const tidy = (text: string) => text.replace(/\s+/g, " ").trim();
/** Facts sit under a name, so "He is a captain" can say "Is a captain". */
const plainFact = (text: string) =>
  tidy(text).replace(/^(?:He|She|They) (?=[a-z])(\p{Ll})/u, (_, first: string) => first.toUpperCase());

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
    const met = (word: string) => readBefore.has(word) || here.has(word);
    return capitals(text).every(
      // One "Bridgeburner" is no surprise to someone who has read of the Bridgeburners.
      ({ word, opens }) =>
        met(word) || met(`${word}s`) || met(word.replace(/s$/, "")) || (opens && !bookNames.has(word)),
    );
  };
  /**
   * When some text may be shown, as an offset in the passage. If it uses a name from further on than its line,
   * the line is wrong, so it waits until the whole passage has been read. Null if the name isn't in it at all.
   */
  const showAt = (text: string, line: Span) =>
    mentioned(text, line.end) ? line.end : mentioned(text, passage.length) ? passage.length : null;

  const everything = guideAt(parts, EVERYTHING);
  const shift = (line: Span): Span => ({ start: start + line.start, end: start + line.end });

  const known: GuideEntry[] = [...everything.characters, ...everything.places];
  const before = inOrder(parts).at(-1);
  /** Whether someone was around in the stretch just before this one, so this may be the same scene. */
  const isRecent = (entry: Entry) => {
    const last = entry.facts.at(-1) ?? entry.names.at(-1);
    return !!last && !!before && last.chapter === before.chapter && last.at >= before.start;
  };

  let count = Math.max(0, ...parts.flatMap((p) => p.entries.map((e) => Number(e.id.slice(1)))));
  const entries = new Map<string, GuideFacts>();
  /** What the AI called each new entry, and the id it got here. */
  const newIds = new Map<string, string>();
  const claims: { first: string; second: string; quotes: string[] }[] = [];

  for (const given of answer.entries) {
    // Given two at once, as in "The tall man / Edward", the real name is the one that counts.
    const called = given.name.split(/\s+\/\s+/).map(tidy);
    const name = called.find((n) => nameWords(n).some((word) => bookNames.has(word))) ?? called[0]!;
    const facts: Stamped[] = [];
    for (const { fact, quote } of given.facts) {
      const line = find(quote);
      const text = plainFact(fact);
      const at = line && text ? showAt(text, line) : null;
      if (line && at !== null) facts.push({ text, at: start + at, proof: shift(line) });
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
    // Only what's known by the line that shows it, so that nothing later settles it.
    const facts = (by: number) => [
      ...(old?.role ? [`${old.role}.`] : []),
      ...(old?.facts.slice(-8).map((f) => f.text) ?? []),
      ...(now?.role && now.role.at <= by ? [`${now.role.text}.`] : []),
      ...(now?.facts.filter((f) => f.at <= by).map((f) => f.text) ?? []),
    ];
    return kind && name ? { kind, name, facts } : null;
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
    // It may be a scene that began before this passage.
    const opening = Math.max(0, start + Math.min(at - 3000, Math.min(...lines.map((l) => l.start)) - 500));
    // Keep the entry met first, since its number is lower.
    const [into, from] = Number(first.slice(1)) < Number(second.slice(1)) ? [first, second] : [second, first];
    joins.push({
      from,
      into,
      at: start + at,
      question: {
        first: { name: a.name, facts: a.facts(start + at) },
        second: { name: b.name, facts: b.facts(start + at) },
        text: chapterText(chapters[chapter]!).slice(opening, start + at),
        lines: lines.map((l) => passage.slice(l.start, l.end)),
      },
    });
  }

  const summary = tidy(answer.summary);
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
    const late = until(entry.id);
    const wait = <T extends { at: number }>(stamped: T): T => ({ ...stamped, at: Math.max(stamped.at, late) });
    const { names, facts, role, deed, seen, died } = entry;
    return {
      ...entry,
      names: names.map(wait),
      facts: facts.map(wait),
      ...(role && { role: wait(role) }),
      ...(deed && { deed: wait(deed) }),
      ...(seen && { seen: { ...seen, at: Math.max(seen.at, late, until(seen.place)) } }),
      ...(died !== undefined && { died: Math.max(died, late) }),
    };
  });
  return { ...part, merges, entries };
}

/** The name that things are saved under, which stays the same whatever the reader calls them. */
export const savedName = (entry: GuideEntry) => entry.guideName ?? entry.name;

/** Every name something saved about them could be under. */
export const savedNames = (entry: GuideEntry) => [savedName(entry), ...entry.names.map((n) => n.text)];

/** Other names they go by, without those that are only part of the main one. */
export const otherNames = (entry: GuideEntry) => entry.alsoKnownAs.filter((name) => !isPiece(name, entry.name));

/** Whether a note is about an entry or uses one of its names in full, or may refer to it at all. */
export function mentions(note: Note, entry: GuideEntry, match: "full" | "any"): boolean {
  const { about } = note;
  if (about && about.kind === entry.kind && entry.names.some((n) => n.text === about.name)) return true;
  const said = wordsOf(note);
  if (match === "any") return entry.names.some((name) => refersTo(wordsIn(said), name));
  const simple = (text: string) =>
    ` ${text
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim()} `;
  return [entry.name, ...entry.names.map((n) => n.text)].some((name) => simple(said).includes(simple(name)));
}

/** What some requests cost, in US dollars. */
export function costOf(parts: { tokens: Tokens }[]): number {
  // Early guides only counted tokens. They were all made by Claude, at these prices.
  return parts.reduce((sum, { tokens: t }) => sum + (t.cost ?? (t.input * 0.1 + t.output * 0.5) / 1_000_000), 0);
}

function inOrder(parts: GuidePart[]): GuidePart[] {
  return [...parts].sort((a, b) => a.index - b.index);
}
