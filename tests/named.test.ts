import { describe, expect, it } from "vitest";
import type { Guide, GuideEntry } from "@/lib/guide";
import { nameAt, namedBy, namesOn } from "@/lib/named";
import { restOfSentence, sentenceAround } from "@/lib/text";

const entry = (id: string, kind: "character" | "place", ...names: (string | [string])[]): GuideEntry => ({
  id,
  kind,
  name: [names[0]!].flat()[0]!,
  alsoKnownAs: [],
  names: names.map((n) =>
    typeof n === "string" ? { text: n, chapter: 0, at: 0 } : { text: n[0], real: false, chapter: 0, at: 0 },
  ),
  facts: [],
  deeds: new Map(),
  seen: [],
});
const guide: Guide = {
  characters: [
    entry("holmes", "character", "Sherlock Holmes"),
    entry("mortimer", "character", "Dr. James Mortimer"),
    entry("charles", "character", "Sir Charles Baskerville"),
    entry("henry", "character", "Sir Henry Baskerville"),
    entry("stapleton", "character", "Mr. Stapleton"),
    entry("cab", "character", ["The man in the cab"]),
  ],
  places: [entry("hall", "place", "Baskerville Hall"), entry("london", "place", "London")],
  reveals: [],
  ties: [],
  story: [],
};
const who = (quote: string) => namedBy(guide, quote).map((e) => e.id);

it("knows people by their full name or part of it", () => {
  expect(who("Dr.\u00a0Mortimer")).toEqual(["mortimer"]);
  expect(who("Mortimer’s")).toEqual(["mortimer"]);
  expect(who("Mr. Sherlock Holmes")).toEqual(["holmes"]);
  expect(who("London")).toEqual(["london"]);
  expect(who("the man in the cab")).toEqual(["cab"]);
});

it("offers everyone a shared name could mean, but nobody it can't", () => {
  expect(who("Baskerville")).toEqual(["charles", "henry", "hall"]);
  expect(who("Sir Henry")).toEqual(["henry"]);
  expect(who("Baskerville Hall")).toEqual(["hall"]);
  expect(who("Miss Stapleton")).toEqual([]);
  expect(who("Watson")).toEqual([]);
  expect(who("man")).toEqual([]);
  expect(who("sir")).toEqual([]);
  expect(who("Holmes waited in his gown")).toEqual([]);
});

it("finds who a page names", () => {
  const on = (text: string) => namesOn(guide, text).map((e) => e.id);
  expect(on("“This is Sir Henry Baskerville,” said Dr. Mortimer.")).toEqual(["mortimer", "henry"]);
  expect(on("The Baskerville family is old.")).toEqual([]);
  expect(on("I saw the man in the cab in London.")).toEqual(["cab", "london"]);
});

it("finds the sentence around some words, going no further than has been read", () => {
  const text = "It rained. “Dr. Mortimer had a pugnacious face,” he said. Then it stopped.\nNext.";
  const at = text.indexOf("pugnacious");
  const sentence = (limit = text.length) => {
    const { start, end } = sentenceAround(text, at, at + 10, limit);
    return text.slice(start, end);
  };
  expect(sentence()).toBe("“Dr. Mortimer had a pugnacious face,” he said.");
  expect(sentence(at + 15)).toBe("“Dr. Mortimer had a pugnacious face");
});

describe("the rest of a sentence on the next page", () => {
  const text = "It rained. “Dr. Mortimer had a pugnacious face,” he said. Then it stopped.\nNext.";
  const upTo = (words: string) => text.indexOf(words) + words.length;
  const rest = (from: string, to: string, page: string) => {
    const end = restOfSentence(text, text.indexOf(from), upTo(to), upTo(page));
    return end === null ? null : text.slice(text.indexOf(from), end);
  };
  it("goes on to the end of the sentence", () => {
    expect(rest("“Dr.", "Dr. Mortimer had", "Dr. Mortimer had ")).toBe(
      "“Dr. Mortimer had a pugnacious face,” he said.",
    );
    expect(rest("Mortimer", "face,”", "face,” ")).toBe("Mortimer had a pugnacious face,” he said.");
  });
  it("has nothing to add when the sentence or its paragraph ends on the page", () => {
    expect(rest("It", "rained.", "rained. ")).toBeNull();
    expect(rest("It", "rained", "rained. ")).toBeNull();
    expect(rest("Then", "stopped.", "stopped.\n")).toBeNull();
  });
  it("isn't offered before the last word on the page", () => {
    expect(rest("Mortimer", "had", "had a pug")).toBeNull();
  });
});

it("finds the whole name around the word that was tapped", () => {
  const text =
    "And Holmes met Sir Henry Baskerville at Baskerville Hall. The doctor, Dr. Mortimer, thanked London’s man.";
  const at = (word: string, nth = 0) => {
    let i = text.indexOf(word);
    while (nth-- > 0) i = text.indexOf(word, i + 1);
    const found = nameAt(guide, text, i + 1);
    return found && [text.slice(found.start, found.end), ...found.entries.map((e) => e.id)];
  };
  expect(at("Holmes")).toEqual(["Holmes", "holmes"]);
  for (const word of ["Sir", "Henry", "Baskerville"]) expect(at(word)).toEqual(["Sir Henry Baskerville", "henry"]);
  expect(at("Baskerville", 1)).toEqual(["Baskerville Hall", "hall"]);
  expect(at("Hall")).toEqual(["Baskerville Hall", "hall"]);
  expect(at("Mortimer")).toEqual(["Dr. Mortimer", "mortimer"]);
  expect(at("London")).toEqual(["London’s", "london"]);
  for (const word of ["And", "met", "The", "doctor", "man"]) expect(at(word)).toBeNull();
  expect(nameAt(guide, text, text.indexOf(" met"))).toBeNull();
  // A chapter's name and its first words are two names.
  expect(nameAt(guide, "Mr. Sherlock Holmes\nMr. Sherlock Holmes, who", 6)).toMatchObject({ start: 0, end: 19 });
});
