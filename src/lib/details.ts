import { type Guide, type GuideEntry, guideAt, type Stretch } from "./guide";
import type { DetailAnswer, DetailRequest } from "./guide-schema";
import type { GuideFacts, GuidePart, Tie } from "./types";
import { refersTo, wordsIn } from "./words";

/**
 * Who people are, how they're connected and where they were last seen.
 *
 * This is worked out from facts already in the guide, never from the book, so it's cheap and can't change
 * them. Each detail says which facts show it, and stays hidden until the reader has reached the last of those.
 */

/** How many parts to gather facts from at once. Any fewer would cost more, and more would keep readers waiting. */
const AT_ONCE = 4;
const EVERYTHING = { chapter: Infinity, offset: Infinity };

/** The next parts whose facts haven't been looked at together, once there are enough or their chapter has ended. */
export function undetailed(parts: GuidePart[], stretches: Stretch[]): GuidePart[] | null {
  const from = parts.findLastIndex((p) => p.ties) + 1;
  const first = parts[from];
  if (!first) return null;
  const group: GuidePart[] = [];
  for (const part of parts.slice(from)) {
    if (part.chapter !== first.chapter) return group;
    group.push(part);
    if (group.length === AT_ONCE) return group;
  }
  return stretches[group.at(-1)!.index + 1]?.chapter === first.chapter ? null : group;
}

interface Asked {
  request: DetailRequest;
  /** Where the reader learns each numbered fact, in the group's chapter. */
  at: number[];
}

/** What to ask about a group of parts, or null if they say nothing. */
export function detailsFor(parts: GuidePart[], group: GuidePart[]): Asked | null {
  const upTo = parts.filter((p) => p.index <= group.at(-1)!.index);
  const guide = guideAt(upTo, EVERYTHING);
  const all = [...guide.characters, ...guide.places];
  const { chapter } = group[0]!;
  const inGroup = (at: number, of: number) => of === chapter && at > group[0]!.start && at <= group.at(-1)!.end;
  const facts = all.flatMap((e) =>
    e.facts.filter((f) => inGroup(f.at, f.chapter)).map((f) => ({ id: e.id, text: f.text, at: f.at })),
  );
  if (facts.length === 0) return null;
  const story = group.filter((p) => p.summary).map((p) => ({ text: p.summary, at: p.end }));
  const said = wordsIn([...facts, ...story].map((f) => f.text).join("\n"));
  const here = all.filter((e) => facts.some((f) => f.id === e.id) || e.names.some((n) => refersTo(said, n)));
  const ids = new Set(here.map((e) => e.id));
  return {
    request: {
      entries: here.map((e) => ({
        id: e.id,
        kind: e.kind,
        names: [e.name, ...e.alsoKnownAs],
        ...(e.role && { role: e.role }),
      })),
      ties: tiesNow(guide).filter((t) => ids.has(t.a) && ids.has(t.b)),
      facts: [...facts, ...story].map(({ at: _, ...fact }) => fact),
    },
    at: [...facts, ...story].map((f) => f.at),
  };
}

/** How things stand between each two people. */
function tiesNow({ ties }: Guide): DetailRequest["ties"] {
  const now = new Map(ties.map((t) => [[t.a, t.b].sort().join(), t]));
  return [...now.values()].map(({ a, b, ofA, ofB }) => ({ a, b, text: ofA === ofB ? ofA : `${ofA}. ${ofB}` }));
}

/** Words that leave you guessing who's meant when something is read by itself. */
const VAGUE = /\b(he|him|his|she|her|hers|they|them|their|its)\b/i;
const tidy = (text: string) => text.replace(/\s+/g, " ").trim().replace(/\.$/, "");

/** Checks the details, and adds those that hold up to the last part of the group. */
export function addDetails(parts: GuidePart[], group: GuidePart[], { request, at }: Asked, answer: DetailAnswer) {
  const last = group.at(-1)!;
  const guide = guideAt(
    parts.filter((p) => p.index <= last.index),
    EVERYTHING,
  );
  const known = new Map(
    [...guide.characters, ...guide.places]
      .filter((e) => request.entries.some((r) => r.id === e.id))
      .map((e) => [e.id, e]),
  );
  /** Where the reader has learned all of these facts, met everyone involved, and knows who's who. */
  const from = (facts: number[], involved: GuideEntry[]) => {
    const points = facts.map((n) => at[n - 1]);
    if (points.length === 0 || points.some((p) => p === undefined)) return null;
    const met = involved.flatMap((e) => {
      const first = e.names[0]!;
      return first.chapter === last.chapter ? [first.at] : [];
    });
    const reveals = guide.reveals
      .filter((r) => r.chapter === last.chapter && involved.some((e) => e.id === r.entryId))
      .map((r) => r.at);
    return Math.max(...(points as number[]), ...met, ...reveals);
  };
  const said = wordsIn(
    [...request.facts.map((f) => f.text), ...request.entries.flatMap((e) => [...e.names, e.role ?? ""])].join("\n"),
  );
  /** Whether every name in some text is one the AI was given, rather than something it knows about the book. */
  const given = (text: string) =>
    [...text.matchAll(/(?<=\S )\p{Lu}[\p{L}’']+/gu)].every(([word]) => [...wordsIn(word)].every((w) => said.has(w)));

  const entries = new Map(last.entries.map((e) => [e.id, { ...e }]));
  const entryOf = ({ id, kind }: GuideEntry): GuideFacts => {
    let entry = entries.get(id);
    if (!entry) entries.set(id, (entry = { id, kind, names: [], facts: [] }));
    return entry;
  };

  for (const { id, role, facts } of answer.roles) {
    const entry = known.get(id);
    const text = tidy(role);
    const when = entry && from(facts, [entry]);
    if (!entry || when == null || !text || VAGUE.test(text) || !given(text)) continue;
    if (text.split(" ").length <= 12) entryOf(entry).role = { text, at: when };
  }
  for (const { id, place, facts } of answer.seen) {
    const [person, where] = [known.get(id), known.get(place)];
    const when = person && where && from(facts, [person, where]);
    if (when == null || person?.kind !== "character" || where?.kind !== "place") continue;
    entryOf(person).seen = { place, at: when };
  }
  for (const { id, facts } of answer.died) {
    const entry = known.get(id);
    const when = entry && from(facts, [entry]);
    if (when != null && entry?.kind === "character") entryOf(entry).died = when;
  }
  const ties: Tie[] = [];
  for (const { a, b, tie, facts } of answer.ties) {
    const [one, two] = [known.get(a), known.get(b)];
    const text = tidy(tie);
    const when = one && two && from(facts, [one, two]);
    if (when == null || a === b || one?.kind !== "character" || two?.kind !== "character" || !given(text)) continue;
    // It's read on both their pages, so it has to say who both of them are.
    const words = wordsIn(text);
    const named = [one, two].filter((e) =>
      e.names.some((n) =>
        n.real === false ? [...wordsIn(n.text)].some((w) => w.length > 3 && words.has(w)) : refersTo(words, n),
      ),
    ).length;
    if (named === 2 || (named === 1 && !VAGUE.test(text))) ties.push({ a, b, ofA: text, ofB: text, at: when });
  }
  return { ...last, entries: [...entries.values()], ties };
}
