import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { parseEpub } from "@/lib/epub";
import { addDetails, detailsFor, undetailed } from "@/lib/details";
import {
  draft,
  estimate,
  goalFor,
  guideAt,
  guideStart,
  isStory,
  isWorthReading,
  knownFor,
  settle,
  stretchesOf,
} from "@/lib/guide";
import { agreed, type GuideAnswer } from "@/lib/guide-schema";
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
    expect(facts(["He is wary of the lane.", "Mr. Holmes sat by the fire"])).toHaveLength(1);
  });

  it("holds back a fact whose words come before a name it uses", () => {
    // Watson is in the same passage, but further on than this quote.
    expect(facts(["He is with Watson.", "Mr. Holmes sat by the fire"])[0]).toMatchObject({
      text: "Is with Watson.",
      at: length(0),
    });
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

describe("reading on", () => {
  const cuts = (chapter: number, count: number) =>
    Array.from({ length: count }, (_, i) => ({ chapter, start: i * 6000, end: (i + 1) * 6000 }));
  const stretches = [...cuts(0, 2), ...cuts(1, 4), ...cuts(2, 30)];

  it("goes to the end of the chapter, or a little ahead in a very long one", () => {
    expect(goalFor(stretches, { chapter: 1, offset: 10 })).toEqual({ count: 6, chapter: 1, whole: true });
    expect(goalFor(stretches, { chapter: 2, offset: 10 })).toEqual({ count: 12, chapter: 2, whole: false });
    expect(goalFor(stretches, { chapter: 2, offset: 179_000 })).toEqual({ count: 36, chapter: 2, whole: true });
  });

  it("guesses the cost from what this book has taken so far", () => {
    const paid = (input: number, output: number) => ({ tokens: { input, output } }) as GuidePart;
    expect(estimate([], 2, [0.3, 2.5])).toBeGreaterThan(0);
    const parts = [paid(0, 0), paid(1000, 100), paid(2000, 200), paid(3000, 300)];
    expect(estimate(parts, 10, [1, 10])).toBeCloseTo(0.04);
  });
});

it("starts with the prologue, or Chapter 1", () => {
  const start = (...titles: string[]) =>
    guideStart(titles.map((title) => chapter(title, title === "" ? "" : "Some words of the story.")));
  expect(start("Cover", "Dedication", "Dramatis Personae", "Prologue", "Chapter One", "Chapter Two", ...rest)).toBe(3);
  expect(start("Title Page", "Introduction", "I: The Boy", "II", ...rest)).toBe(2);
  expect(start("Preface to the Tenth Edition", "Book One: Pale", "Prologue", "1", "2", ...rest)).toBe(1);
  expect(start("Foreword by a Friend", "A Note on the Text", "The Storm", "The Calm")).toBe(2);
  expect(start("The Storm", "The Calm")).toBe(0);
  expect(start("Introduction")).toBe(0);
  // Something called "1" halfway through isn't where the book starts.
  expect(start("The Storm", "The Calm", "The Sea", "1", "2")).toBe(0);

  const chapters = [
    chapter("Introduction", "Holmes dies."),
    chapter("Chapter 1", "Mr. Holmes sat."),
    ...rest.map((t) => chapter(t, "More.")),
  ];
  const stretches = stretchesOf(chapters);
  expect(stretches.slice(0, 2).map((s) => isWorthReading(chapters, s))).toEqual([false, true]);
  // Agreeing to a guide while still in the introduction covers the first chapter.
  expect(goalFor(stretches, { chapter: 0, offset: 0 }, guideStart(chapters))).toEqual({
    count: 2,
    chapter: 1,
    whole: true,
  });
});

/** Enough later chapters that a few short pages at the front are a small part of the book. */
const rest = Array.from({ length: 30 }, (_, i) => `Chapter ${i + 3}`);

it("knows a story from a copyright page", () => {
  const told = (title: string, body: string) => isStory(chapter(title, body), body);
  expect(told("Prologue", "It was a dark night.")).toBe(true);
  expect(told("Index of Dreams", "It was a dark night.")).toBe(true);
  expect(told("Contents", "Chapter 1")).toBe(false);
  expect(told("The Book", "© 2020 The Author. All rights reserved.")).toBe(false);
});

it("knows a name whichever apostrophe it has, one of a group by the name of all, and the real one of two", () => {
  const words = [chapter("1", "The tall man was K’azz of Y’ghatan, and the Bridgeburners feared K’azz.")];
  const given = person("new1", "The tall man / K'azz", ["Every Bridgeburner fears him in Y'ghatan.", "feared K'azz"]);
  const { part } = draft(
    answer({ entries: [{ ...given, named: true }] }),
    { ...stretch(0), end: 72 },
    words,
    [],
    tokens,
  );
  expect(part.entries[0]).toMatchObject({ names: [{ text: "K'azz", real: true }], facts: [{}] });
});

it("won't take a man and a woman for one person, whatever else the second look says", () => {
  const said = { otherReading: "None", same: true };
  expect(agreed({ ...said, first: "woman", second: "man" })).toBe(false);
  expect(agreed({ ...said, first: "woman", second: "unclear" })).toBe(true);
});

describe("roles, connections and places", () => {
  const town = [
    chapter(
      "1",
      "Anna walked into the Red Lion and sat by the fire.",
      "Her brother Tom ran the place, and poured her a drink.",
      "“Father is dead,” Anna told Tom at last.",
    ),
  ];
  const text = chapterText(town[0]!);
  const upTo = (words: string) => ({ chapter: 0, offset: text.indexOf(words) + words.length });
  const place = { bookId: "b", index: 0, chapter: 0, start: 0, end: text.length };
  const { part } = draft(
    answer({
      entries: [
        person(
          "n1",
          "Anna",
          ["Comes in from outside.", "sat by the fire"],
          ["Brings bad news.", "Anna told Tom at last"],
        ),
        person("n2", "Tom", ["Is Anna's brother and runs the Red Lion.", "Her brother Tom ran the place"]),
        { ...person("n3", "Red Lion", ["Has a fire.", "sat by the fire"]), kind: "place" },
      ],
      summary: "Anna brings Tom bad news.",
    }),
    place,
    town,
    [],
    tokens,
  );
  const asked = detailsFor([part], [part])!;
  const fact = (words: string) => asked.request.facts.findIndex((f) => f.text.includes(words)) + 1;
  const [anna, tom, inn] = ["Anna", "Tom", "Red Lion"].map(
    (name) => asked.request.entries.find((e) => e.names[0] === name)!.id,
  ) as [string, string, string];
  const runs = fact("runs the Red Lion");
  const detailed = addDetails([part], [part], asked, {
    roles: [
      { id: tom, role: "Keeper of the Red Lion.", facts: [runs] },
      { id: anna, role: "His sister", facts: [runs] },
      { id: inn, role: "Haunt of Moriarty", facts: [runs] },
    ],
    ties: [
      { a: anna, b: tom, tie: "Tom is Anna's brother.", facts: [runs] },
      { a: anna, b: tom, tie: "She trusts him.", facts: [runs] },
      { a: anna, b: tom, tie: "Anna misses Tom.", facts: [99] },
      { a: anna, b: inn, tie: "Anna drinks at the Red Lion.", facts: [1] },
    ],
    seen: [{ id: tom, place: inn, facts: [runs] }],
    died: [],
  });

  it("shows them once the facts behind them have been read", () => {
    const before = guideAt([detailed], upTo("sat by the fire"));
    expect([before.ties, before.characters.map((c) => c.role)]).toEqual([[], [undefined]]);
    const { characters, places, ties } = guideAt([detailed], upTo("Tom ran the place"));
    expect(characters.find((c) => c.id === tom)).toMatchObject({
      role: "Keeper of the Red Lion",
      seen: [{ place: inn, chapter: 0 }],
    });
    // One leaves you guessing whose, and the other names someone the facts never do.
    expect([characters.find((c) => c.id === anna)!.role, places[0]!.role]).toEqual([undefined, undefined]);
    expect(ties.map((t) => t.ofA)).toEqual(["Tom is Anna's brother"]);
  });

  it("leaves the facts as they were", () => {
    expect(detailed.entries.map((e) => e.facts)).toEqual(part.entries.map((e) => e.facts));
    expect(detailed.summary).toBe(part.summary);
  });

  it("waits for four parts or the end of a chapter, and catches up on older guides", () => {
    const cut = (chapter: number, index: number) => ({ chapter, start: index * 10, end: index * 10 + 10 });
    const stretches = [0, 0, 1, 1, 1, 1, 1, 1].map(cut);
    const made = stretches.map((s, index) => ({ ...part, ...s, index, id: `p${index}` }));
    const group = (count: number, done = -1) =>
      undetailed(
        made.slice(0, count).map((p, i) => (i === done ? { ...p, ties: [] } : p)),
        stretches,
      )?.map((p) => p.index);
    expect(group(1)).toBeUndefined();
    expect(group(2)).toEqual([0, 1]);
    expect(group(8)).toEqual([0, 1]);
    expect(group(5, 1)).toBeUndefined();
    expect(group(6, 1)).toEqual([2, 3, 4, 5]);
    expect(group(8, 5)).toEqual([6, 7]);
    expect(group(8, 7)).toBeUndefined();
  });
});
