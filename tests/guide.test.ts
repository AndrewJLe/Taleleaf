import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { parseEpub } from "@/lib/epub";
import { draft, guideAt, knownFor, settle, stretchesOf } from "@/lib/guide";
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
/** A stretch whose joins all hold up. */
const toPart = (...given: Parameters<typeof draft>) => {
  const { part, joins } = draft(...given);
  return settle(part, joins);
};
const person = (id: string, name: string, ...facts: [string, string][]) => ({
  id,
  kind: "character" as const,
  name,
  named: !/^(the|an?) /i.test(name),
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
        same: [{ first: "e3", second: "e2", quotes: ["It was Edward"] }],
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
      answer({ entries: [person("new", "Nobody")], same: [{ first: "e1", second: "e9", quotes: ["Holmes smiled."] }] }),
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

describe("who is who", () => {
  const run = (chapters: Chapter[], index: number, over: Partial<GuideAnswer>, parts: GuidePart[], agree = true) => {
    const place = { bookId: "b", index, chapter: index, start: 0, end: chapterLength(chapters[index]!) };
    const { part, joins } = draft(answer(over), place, chapters, parts, tokens);
    return { part: settle(part, agree ? joins : []), joins };
  };
  const everyone = (parts: GuidePart[]) => guideAt(parts, { chapter: 99, offset: 0 }).characters;
  const shown = (parts: GuidePart[]) => everyone(parts).map((c) => [c.name, ...c.alsoKnownAs]);

  const road = [
    chapter(
      "1",
      "“You’re the fisherman’s daughter,” the old woman said. “I seen you afore on the road.”",
      "“Five candles I burn every night, five candles to keep old Rigga company. It’s a tired house, full of tired things and me one of them, lass.”",
      "The girl nodded, and Rigga took the coin. Later, Rigga slept.",
    ),
  ];
  const rigga = {
    entries: [
      person("new1", "The old woman", ["Has seen the girl before.", "I seen you afore on the road"]),
      person("new2", "Rigga", ["Takes a coin.", "Rigga took the coin"]),
    ],
    same: [
      { first: "new1", second: "new2", quotes: ["five candles to keep old Rigga company", "Rigga took the coin"] },
    ],
  };
  const upTo = (words: string) => ({ chapter: 0, offset: chapterText(road[0]!).indexOf(words) + words.length });

  it("joins a description and a name in one passage, by its real name, once the last line is read", () => {
    const { part, joins } = run(road, 0, rigga, []);
    expect(shown([part])).toEqual([["Rigga", "The old woman"]]);
    // Nothing past the proof is used to settle it.
    expect(joins[0]!.question.text.endsWith("Rigga took the coin")).toBe(true);
    expect(joins[0]!.question.lines).toHaveLength(2);
    const early = guideAt([part], upTo("old Rigga company"));
    expect(early.characters).toEqual([]);
    expect(early.reveals).toEqual([]);
    expect(guideAt([part], upTo("Rigga took the coin")).reveals).toHaveLength(1);
  });

  it("keeps them apart if the second look disagrees, as when Rigga is a cat", () => {
    const { part } = run(road, 0, rigga, [], false);
    expect(shown([part])).toEqual([["The old woman"], ["Rigga"]]);
    expect(guideAt([part], upTo("on the road")).characters.map((c) => c.name)).toEqual(["The old woman"]);
  });

  it("needs lines that are in the book", () => {
    const same = [{ first: "new1", second: "new2", quotes: ["Rigga was the old woman"] }];
    expect(run(road, 0, { ...rigga, same }, []).joins).toEqual([]);
  });

  const men = [
    chapter("1", "A strange man limped by the well.", "He was gone by dusk."),
    chapter("2", "Snow fell on the town all day."),
    chapter("3", "A strange man sang in the tavern. He was called Tobin.", "Everyone liked Tobin."),
  ];
  const limped = run(
    men,
    0,
    { entries: [person("new1", "The strange man", ["Limps.", "limped by the well"])] },
    [],
  ).part;
  const snow = run(men, 1, {}, [limped]).part;
  const sang = (id: string): Partial<GuideAnswer> => ({
    entries: [person(id, "The strange man", ["Sings.", "sang in the tavern"])],
  });

  it("doesn't take a second strange man for the first", () => {
    const { part, joins } = run(men, 2, sang("new1"), [limped, snow]);
    expect(joins).toEqual([]);
    expect(everyone([limped, snow, part])).toHaveLength(2);
  });

  it("asks for proof even when Claude reuses his id", () => {
    const { part, joins } = run(men, 2, sang("e1"), [limped, snow], false);
    expect(joins).toHaveLength(1);
    expect(everyone([limped, snow, part]).map((c) => c.facts.length)).toEqual([1, 1]);
    expect(everyone([limped, snow, run(men, 2, sang("e1"), [limped, snow]).part])).toHaveLength(1);
  });

  it("follows a description within the same scene", () => {
    const next = [men[0]!, chapter("2", "The strange man came back at dawn.")];
    const over = { entries: [person("e1", "The strange man", ["Comes back.", "came back at dawn"])] };
    const { part, joins } = run(next, 1, over, [limped]);
    expect(joins).toEqual([]);
    expect(everyone([limped, part])).toHaveLength(1);
  });

  it("won't rename someone without proof", () => {
    const over = { entries: [person("e1", "Tobin", ["Is liked.", "Everyone liked Tobin"])] };
    expect(shown([limped, snow, run(men, 2, over, [limped, snow], false).part])).toEqual([
      ["The strange man"],
      ["Tobin"],
    ]);
    expect(shown([limped, snow, run(men, 2, over, [limped, snow]).part])).toEqual([["Tobin", "The strange man"]]);
  });

  it("tells Claude where it last saw someone it has no name for", () => {
    expect(knownFor([limped, snow], "a strange man")[0]!.seen).toContain("earlier chapter: Limps.");
    expect(knownFor([one], "Holmes").find((k) => k.names[0] === "Mr. Holmes")!.seen).toBeUndefined();
  });

  it("treats a name the book doesn't use as one as a description", () => {
    const over = { entries: [{ ...person("new1", "The Strange Man", ["Limps.", "limped by the well"]), named: true }] };
    expect(run(men, 0, over, []).part.entries[0]!.names[0]!.real).toBe(false);
  });
});
