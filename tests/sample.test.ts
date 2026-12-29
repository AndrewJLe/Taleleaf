import "fake-indexeddb/auto";
import { readFile, writeFile } from "node:fs/promises";
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { check, readSoFar } from "@/lib/ask";
import { bestChain } from "@/lib/chain";
import { addBook, bookKey, db } from "@/lib/db";
import { parseEpub } from "@/lib/epub";
import { draft, guideAt, GUIDE_VERSION, stretchesOf } from "@/lib/guide";
import { type Extras, isReadyMade, prepareSample, readyQuestions, SAMPLE } from "@/lib/sample";
import { chapterLength, chapterText } from "@/lib/text";
import type { GuidePart, ParsedBook } from "@/lib/types";
import { finder } from "@/lib/words";
import { QUESTIONS, STRETCHES } from "./fixtures/hound";

let book: ParsedBook;
let extras: Extras;
const JSON_FILE = `public${SAMPLE.extras}`;

beforeAll(async () => {
  book = await parseEpub(new Blob([await readFile(`public${SAMPLE.file}`)]));
  extras = build();
  if (process.env.UPDATE_SAMPLE) await writeFile(JSON_FILE, JSON.stringify(extras));
});

/** Puts what's written through the checks that any guide or answer goes through, losing nothing on the way. */
function build(): Extras {
  const { chapters } = book;
  const stretches = stretchesOf(chapters);
  const guide: GuidePart[] = [];
  const ids = new Map<string, string>();
  STRETCHES.forEach(({ summary, told }, index) => {
    const answer = {
      summary,
      same: [],
      entries: told.map((t) => ({
        id: ids.get(t.who) ?? `new:${t.who}`,
        kind: t.place ? ("place" as const) : ("character" as const),
        name: t.name,
        named: !t.unnamed,
        facts: t.facts.map(([fact, quote]) => ({ fact, quote })),
      })),
    };
    const place = { ...stretches[index]!, index, bookId: SAMPLE.id };
    const { part, joins } = draft(answer, place, chapters, guide, { input: 0, output: 0, cost: 0 });
    const label = `stretch ${index}`;
    expect(joins, label).toEqual([]);
    expect(part.summary, label).toBe(summary);
    expect(part.entries.flatMap((e) => e.facts.map((f) => f.text)).sort(), label).toEqual(
      told.flatMap((t) => t.facts.map(([fact]) => fact)).sort(),
    );
    for (const t of told) {
      const id = part.entries.find((e) => e.facts.some((f) => f.text === t.facts[0]![0]))!.id;
      expect(ids.get(t.who) ?? id, `${label}: ${t.who} is one entry`).toBe(id);
      ids.set(t.who, id);
    }
    guide.push({ ...part, id: `sample:${index}`, prev: index ? `sample:${index - 1}` : null });
  });

  const questions = QUESTIONS.map(({ chapter, question, answer, quotes }) => {
    const find = finder(chapterText(chapters[chapter]!));
    const marker = { chapter, offset: Math.max(...quotes.map((q) => find(q)?.end ?? NaN)) };
    const passages = readSoFar(chapters, marker);
    const checked = check({ answer, quotes }, { question, about: "" }, chapters, marker, passages);
    expect(checked, question).toMatchObject({ answer, trimmed: false });
    expect(checked.sources.length, question).toBe(quotes.length);
    return { question, answer, sources: checked.sources, marker };
  });
  return { guide, questions };
}

it("ships what's written, for the book it's shipped with and the current rules", async () => {
  expect(bookKey({ ...book, chapterLengths: book.chapters.map(chapterLength) })).toBe(SAMPLE.id);
  expect(JSON.parse(await readFile(JSON_FILE, "utf8"))).toEqual(extras);
  expect(extras.guide.every((p) => p.version === GUIDE_VERSION)).toBe(true);
  expect(bestChain(extras.guide)).toHaveLength(STRETCHES.length);
});

it("says nothing before the story does", () => {
  const start = guideAt(extras.guide, SAMPLE.start);
  expect([...start.characters, ...start.places, ...start.story]).toEqual([]);
  // Halfway through Chapter I nobody has met him, so he has no spaniel and no doctor's name.
  const mortimer = guideAt(extras.guide, { chapter: 1, offset: 5000 }).characters.find((c) => /Mortimer/.test(c.name))!;
  expect(mortimer.name).toBe("James Mortimer");
  expect(mortimer.facts.some((f) => /spaniel|tall/.test(f.text))).toBe(false);
});

beforeEach(() => {
  vi.stubGlobal("fetch", async () => new Response(JSON.stringify(extras)));
});
afterEach(async () => {
  vi.unstubAllGlobals();
  await Promise.all([db.books.clear(), db.texts.clear(), db.covers.clear(), db.guide.clear()]);
});

it("gives the sample its guide once, starting at the story", async () => {
  const id = await addBook({ ...book, cover: null });
  await prepareSample(id);
  expect(await db.books.get(id)).toMatchObject({ place: SAMPLE.start, marker: SAMPLE.start });
  const parts = await db.guide.toArray();
  expect(parts).toHaveLength(STRETCHES.length);
  expect(isReadyMade(parts)).toBe(true);

  // Someone who's reading it already keeps their place, and a guide of their own.
  await db.books.update(id, { place: { chapter: 0, offset: 5 }, lastReadAt: 1 });
  await db.guide.clear();
  await db.guide.add({ ...parts[0]!, id: "own" });
  await prepareSample(id);
  expect((await db.books.get(id))?.place).toEqual({ chapter: 0, offset: 5 });
  expect((await db.guide.toArray()).map((p) => p.id)).toEqual(["own"]);
  // Nor does it come back for someone who turned it off.
  await db.guide.clear();
  await db.books.update(id, { guideOn: false });
  await prepareSample(id);
  expect(await db.guide.count()).toBe(0);
  expect(await readyQuestions("another")).toEqual([]);
});
