import type { AskAnswer, AskRequest } from "./ask-schema";
import type { Guide } from "./guide";
import { blockStarts, chapterText } from "./text";
import type { Asked, Chapter, Place, Source } from "./types";
import { capitals, finder, namesIn, plain, refersTo, WORD, wordsIn } from "./words";

/**
 * Questions about the story so far.
 *
 * The AI is never sent anything past the reading marker. To keep the cost of a
 * question small and steady however long the book is, only the passages that suit
 * it are sent, along with the latest page or so and what the guide already knows.
 */

export interface Piece {
  chapter: number;
  start: number;
  end: number;
  text: string;
}

const PIECE_LENGTH = 700;
const PASSAGES_LENGTH = 9000;
const LATEST_LENGTH = 1800;

/** Splits everything read so far into pieces of a paragraph or more. */
export function readSoFar(chapters: Chapter[], marker: Place): Piece[] {
  return chapters.slice(0, marker.chapter + 1).flatMap((chapter, index) => {
    const whole = chapterText(chapter);
    const text = index < marker.chapter ? whole : whole.slice(0, marker.offset);
    const cuts = [0];
    for (const start of blockStarts(chapter.blocks)) {
      if (start < text.length && start - cuts.at(-1)! >= PIECE_LENGTH) cuts.push(start);
    }
    return cuts
      .map((start, i) => ({ chapter: index, start, end: cuts[i + 1] ?? text.length }))
      .map((piece) => ({ ...piece, text: text.slice(piece.start, piece.end) }))
      .filter((piece) => piece.text.trim());
  });
}

const COMMON = new Set(
  `a about after again all also am an and any are as at be been before being between book but by can chapter character
  could did do does doing down explain far for from get go had happen happened happening has have he her here him his how i
  if in into is it its just know like long look made main make many me mean means more most much my no not now of on one or
  other out over page part people person place read recap remember remind said say see she should so some story such summarise
  summarize summary tell than that the their them then there these they thing this those to up us was we were what when where
  which while who whom whose why will with word would you your`.split(/\s+/),
);

/** Rough word endings, so "suspects" also finds "suspected". */
function stem(word: string): string {
  return word.length > 4 ? word.replace(/(?:ing|ed|es|s|e)$/, "") : word;
}

/** The words worth searching for. */
function termsIn(text: string): Set<string> {
  return new Set([...wordsIn(text)].filter((w) => w.length > 1 && !COMMON.has(w)).map(stem));
}

/** How well each piece matches some words. Rare words say more than ones on every page. */
function match(pieces: Piece[], terms: string[]) {
  const counts = pieces.map((piece) => {
    const count = new Map<string, number>();
    for (const [word] of piece.text.matchAll(WORD)) {
      const key = stem(plain(word));
      count.set(key, (count.get(key) ?? 0) + 1);
    }
    return count;
  });
  const worth = new Map(
    terms.map((term) => {
      const found = counts.filter((c) => c.has(term)).length;
      return [term, Math.log(1 + pieces.length / (found + 1))];
    }),
  );
  const scores = counts.map((count) =>
    terms.reduce((sum, term) => {
      const times = count.get(term) ?? 0;
      return sum + (worth.get(term)! * times) / (times + 1.2);
    }, 0),
  );
  return { counts, worth, scores };
}

/** The few pieces that match some words best, best first. */
export function closest(pieces: Piece[], text: string, count: number): Piece[] {
  const { scores } = match(pieces, [...termsIn(text)]);
  return pieces
    .map((piece, i) => ({ piece, score: scores[i]! }))
    .filter((p) => p.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, count)
    .map((p) => p.piece);
}

/** The pieces most likely to answer a question, in book order. A recap takes some from all through the book. */
export function pickPassages(pieces: Piece[], query: string, recap = false): Piece[] {
  const terms = [...termsIn(query)];
  const { counts, worth, scores } = match(pieces, terms);
  const chosen = new Set<number>();
  let room = PASSAGES_LENGTH;
  const take = (i: number) => {
    if (!pieces[i]) return;
    const { length } = pieces[i]!.text;
    if (chosen.has(i) || (length > room && chosen.size > 0)) return;
    chosen.add(i);
    room -= length;
  };

  // The latest page or so, for questions like "what just happened?"
  for (let i = pieces.length - 1, sum = 0; i >= 0 && sum < LATEST_LENGTH; i--) {
    sum += pieces[i]!.text.length;
    take(i);
  }
  if (recap) {
    const steps = Math.ceil(PASSAGES_LENGTH / PIECE_LENGTH);
    for (let i = 0; i < steps; i++) take(Math.floor((i * (pieces.length - 1)) / steps));
  }
  // Where something first comes up is usually where it's introduced.
  for (const term of terms.sort((a, b) => worth.get(b)! - worth.get(a)!).slice(0, 4)) {
    const first = counts.findIndex((c) => c.has(term));
    if (first >= 0) take(first);
  }
  pieces
    .map((_, i) => ({ i, score: scores[i]! }))
    .filter((p) => p.score > 0)
    .sort((a, b) => b.score - a.score || b.i - a.i)
    .forEach((p) => take(p.i));

  return [...chosen].sort((a, b) => a - b).map((i) => pieces[i]!);
}

export function prepare(
  asking: { question: string; about: string },
  chapters: Chapter[],
  marker: Place,
  guide: Guide,
  earlier: Asked[],
  chapterTitle: (chapter: number) => string,
): { request: AskRequest; passages: Piece[] } {
  const recent = earlier.slice(-2).filter((e) => e.answer);
  let query = `${asking.question} ${asking.about}`;
  // "Why did he do that?" only makes sense with the question before it.
  if (termsIn(query).size < 2 && recent.length > 0) query += ` ${recent.at(-1)!.question} ${recent.at(-1)!.answer}`;

  // Look for people by every name the reader knows them by.
  const asked = wordsIn(query);
  const entries = [...guide.characters, ...guide.places];
  const about = entries.filter((e) => e.names.some((name) => refersTo(asked, name)));
  const names = about.flatMap((e) => [e.name, ...e.alsoKnownAs]).join(" ");
  // The guide's own summaries make a better recap, when there are any.
  const recap = guide.story.length === 0 && /\b(so far|recap|summar|remind me|catch me up)/i.test(asking.question);
  const passages = pickPassages(readSoFar(chapters, marker), `${query} ${names}`, recap);

  const known = [...new Set([...about, ...guide.characters.slice(0, 6)])].map((e) => {
    const aka = e.alsoKnownAs.length > 0 ? ` (also ${e.alsoKnownAs.join(", ")})` : "";
    const facts = about.includes(e) ? e.facts.slice(-15) : e.facts.slice(-2);
    return `${e.name}${aka}: ${facts.map((f) => f.text).join(" ")}`;
  });
  return {
    passages,
    request: {
      question: asking.question,
      about: asking.about,
      passages: passages.map((p) => `[${chapterTitle(p.chapter)}]\n${p.text.trim()}`).join("\n\n"),
      guide: known.join("\n").slice(0, 4000),
      story: guide.story
        .map((s) => `${chapterTitle(s.chapter)}: ${s.text}`)
        .join("\n")
        .slice(-4000),
      earlier: recent.map((e) => ({ question: e.question, answer: e.answer })),
    },
  };
}

/** Tells whether some text uses only names from pages that have been read, or that the reader has used. */
export function nameCheck(chapters: Chapter[], marker: Place, own: string): (text: string) => boolean {
  const read = wordsIn(
    readSoFar(chapters, marker)
      .map((p) => p.text)
      .concat(own)
      .join("\n"),
  );
  const names = namesIn(chapters);
  return (text) => capitals(text).every(({ word, opens }) => read.has(word) || (opens && !names.has(word)));
}

/** Removes sentences that name something the reader hasn't met, and finds the quotes in the book. */
export function check(
  given: Pick<AskAnswer, "answer" | "quotes">,
  asking: { question: string; about: string },
  chapters: Chapter[],
  marker: Place,
  passages: Piece[],
): Pick<Asked, "answer" | "trimmed" | "sources"> {
  const safe = nameCheck(chapters, marker, `${asking.question} ${asking.about}`);
  const sentences =
    given.answer.trim().match(/\S[^]*?(?:(?<!\b(?:Mr|Mrs|Ms|Dr|St|Prof|Sir)\.)(?<=[.!?]["”’)]*)\s+|$)/g) ?? [];
  const kept = sentences.filter(safe);

  return {
    answer: kept.join("").trim(),
    trimmed: kept.length < sentences.length,
    sources: findQuotes(given.quotes.slice(0, 3), passages),
  };
}

/** How a question turned out: answered, left out so as not to spoil anything, or not answered by what's been read. */
export type Ending = "found" | "secret" | "sorry";

export function endingOf({ answer, trimmed }: Pick<Asked, "answer" | "trimmed">, answered: boolean): Ending {
  if (!answer && trimmed) return "secret";
  return answer && answered ? "found" : "sorry";
}

/** Finds quotes in some pieces of the book. Any that aren't there are dropped. */
export function findQuotes(quotes: string[], pieces: Piece[]): Source[] {
  const sources: Source[] = [];
  for (const quote of quotes) {
    for (const piece of pieces) {
      const at = finder(piece.text)(quote);
      if (!at) continue;
      const source = {
        chapter: piece.chapter,
        start: piece.start + at.start,
        end: piece.start + at.end,
        quote: piece.text.slice(at.start, at.end),
      };
      if (!sources.some((s) => s.chapter === source.chapter && s.start === source.start)) sources.push(source);
      break;
    }
  }
  return sources;
}
