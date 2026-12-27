import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { parseEpub } from "@/lib/epub";
import { guideAt, knownFor, stretchesOf, toPart } from "@/lib/guide";
import type { GuideAnswer } from "@/lib/guide-schema";
import { chapterLength, chapterText } from "@/lib/text";
import type { Chapter, GuidePart } from "@/lib/types";

const chapter = (title: string, ...lines: string[]): Chapter => ({
  title,
  blocks: lines.map((text) => ({ kind: "paragraph", text, marks: [] })),
});

const book = [
  chapter(
    "1",
    "Mr. Holmes sat by the fire. “Good morning,” said he.",
    "A hooded stranger watched the house from the lane.",
    "Watson noticed the stranger’s limp.",
  ),
  chapter("2", "The stranger threw back his hood. It was Edward, the missing brother!", "Holmes smiled."),
];
const length = (i: number) => chapterLength(book[i]!);
const at = (i: number, words: string) => chapterText(book[i]!).indexOf(words) + words.length;
const stretch = (i: number) => ({ bookId: "b", index: i, chapter: i, start: 0, end: length(i) });
const tokens = { input: 0, output: 0 };
const answer = (over: Partial<GuideAnswer>): GuideAnswer => ({ entries: [], same: [], summary: "", ...over });
const person = (id: string, name: string, ...facts: [string, string][]) => ({
  id,
  kind: "character" as const,
  name,
  facts: facts.map(([fact, quote]) => ({ fact, quote })),
});

const one = toPart(
  answer({
    entries: [
      person("new", "Mr. Holmes", ["He sits by the fire.", "Mr. Holmes sat by the fire"]),
      person(
        "new",
        "The hooded stranger",
        ["Watches the house from the lane.", "watched the house from the lane"],
        ["Walks with a limp.", "noticed the stranger's limp"],
      ),
    ],
    summary: "A hooded stranger watches Holmes’s house.",
  }),
  stretch(0),
  book,
  [],
  tokens,
);
const two = toPart(
  answer({
    entries: [
      person("new", "Edward", ["He is the missing brother.", "It was Edward, the missing brother!"]),
      person("e1", "Mr. Holmes", ["He is pleased.", "Holmes smiled."]),
    ],
    summary: "The stranger is unmasked as Edward.",
  }),
  stretch(1),
  book,
  [one],
  tokens,
);

const names = (parts: GuidePart[], chapterIndex: number, offset: number) =>
  guideAt(parts, { chapter: chapterIndex, offset }).characters.map((c) => c.name);

describe("what the reader sees", () => {
  it("shows nothing before the words that support it", () => {
    expect(names([one, two], 0, 5)).toEqual([]);
    expect(names([one, two], 0, at(0, "by the fire"))).toEqual(["Mr. Holmes"]);
    expect(names([one, two], 0, at(0, "from the lane") - 1)).toEqual(["Mr. Holmes"]);
    expect(names([one, two], 0, at(0, "from the lane"))).toContain("The hooded stranger");
    const early = guideAt([one, two], { chapter: 0, offset: at(0, "from the lane") });
    expect(early.characters.find((c) => c.name.includes("stranger"))!.facts).toHaveLength(1);
  });

  it("adds to the story only once a stretch has been read", () => {
    expect(guideAt([one, two], { chapter: 0, offset: length(0) - 1 }).story).toEqual([]);
    expect(guideAt([one, two], { chapter: 0, offset: length(0) }).story).toHaveLength(1);
    expect(guideAt([one, two], { chapter: 1, offset: 3 }).story).toHaveLength(1);
  });

  it("keeps two entries apart until the reveal, then joins them", () => {
    const three = toPart(
      answer({
        same: [{ first: "e3", second: "e2", quote: "It was Edward" }],
        entries: [person("e2", "Edward", ["He throws back his hood.", "threw back his hood"])],
      }),
      { ...stretch(1), index: 2 },
      book,
      [one, two],
      tokens,
    );
    const parts = [one, two, three];
    const before = guideAt(parts, { chapter: 1, offset: at(1, "It was") });
    expect(before.characters.map((c) => c.name)).not.toContain("Edward");
    // Nor may the hood hint at it a sentence early.
    expect(before.characters.find((c) => c.id === "e2")!.facts).toHaveLength(2);
    expect(before.reveals).toEqual([]);
    const after = guideAt(parts, { chapter: 1, offset: length(1) });
    const edward = after.characters.find((c) => c.id === "e2")!;
    expect(edward.name).toBe("Edward");
    expect(edward.alsoKnownAs).toContain("The hooded stranger");
    expect(after.characters.some((c) => c.id === "e3")).toBe(false);
    expect(after.reveals).toHaveLength(1);
  });
});

describe("what is thrown away", () => {
  const facts = (...given: [string, string][]) =>
    toPart(answer({ entries: [person("new", "Mr. Holmes", ...given)] }), stretch(0), book, [], tokens).entries[0]
      ?.facts ?? [];

  it("drops facts whose words aren't in the book", () => {
    expect(facts(["He is a detective.", "the famous detective"])).toEqual([]);
  });

  it("drops facts that use a name from later on, even with a real quote", () => {
    expect(facts(["He suspects Edward.", "Mr. Holmes sat by the fire"])).toEqual([]);
    expect(facts(["Edward worries him.", "Mr. Holmes sat by the fire"])).toEqual([]);
    // Watson is in the same passage, but further on than this quote.
    expect(facts(["He is with Watson.", "Mr. Holmes sat by the fire"])).toEqual([]);
    expect(facts(["He is wary of the lane.", "Mr. Holmes sat by the fire"])).toHaveLength(1);
  });

  it("drops a summary that names someone not met yet", () => {
    const part = toPart(answer({ summary: "Edward watches the house." }), stretch(0), book, [], tokens);
    expect(part.summary).toBe("");
  });

  it("ignores entries it can't match and reveals about unknown ones", () => {
    const part = toPart(
      answer({ entries: [person("new", "Nobody")], same: [{ first: "e1", second: "e9", quote: "Holmes smiled." }] }),
      stretch(1),
      book,
      [one],
      tokens,
    );
    expect(part.entries).toEqual([]);
    expect(part.merges).toEqual([]);
  });
});

it("recognises someone already known, by id or by name", () => {
  expect(two.entries.map((e) => e.id)).toEqual(["e3", "e1"]);
  const again = toPart(
    answer({ entries: [person("new", "mr. holmes", ["He smiles.", "Holmes smiled."])] }),
    stretch(1),
    book,
    [one],
    tokens,
  );
  expect(again.entries.map((e) => e.id)).toEqual(["e1"]);
  expect(knownFor([one], "Holmes again").map((k) => k.names[0])).toContain("Mr. Holmes");
});

it("covers the whole sample book with stretches of a few pages", async () => {
  const file = await readFile("public/samples/hound-of-the-baskervilles.epub");
  const { chapters } = await parseEpub(new Blob([new Uint8Array(file)]));
  const all = stretchesOf(chapters);
  chapters.forEach((c, i) => {
    const mine = all.filter((s) => s.chapter === i);
    expect(mine[0]!.start).toBe(0);
    expect(mine.at(-1)!.end).toBe(chapterLength(c));
    mine.slice(1).forEach((s, k) => expect(s.start).toBe(mine[k]!.end));
  });
  expect(Math.max(...all.map((s) => s.end - s.start))).toBeLessThan(9000);
  expect(all.length).toBeGreaterThan(40);
  expect(all.length).toBeLessThan(90);
});
