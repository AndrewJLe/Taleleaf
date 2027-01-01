import { readFile } from "node:fs/promises";
import { beforeAll, describe, expect, it } from "vitest";
import { parseEpub } from "@/lib/epub";
import { guideAt } from "@/lib/guide";
import { whereIs } from "@/lib/home-screen";
import { recapOf, worthPausing } from "@/lib/recap";
import { type Extras, SAMPLE } from "@/lib/sample";
import { timeFor } from "@/lib/speed";
import { chapterLength } from "@/lib/text";
import type { Chapter, Note } from "@/lib/types";

let chapters: Chapter[];
let extras: Extras;
beforeAll(async () => {
  chapters = (await parseEpub(new Blob([await readFile(`public${SAMPLE.file}`)]))).chapters;
  extras = JSON.parse(await readFile(`public${SAMPLE.extras}`, "utf8")) as Extras;
});
const at = (chapter: number, offset = chapterLength(chapters[chapter]!)) =>
  guideAt(extras.guide, { chapter, offset });

describe("looking back at a chapter", () => {
  it("says what happened, who was new and what changed", () => {
    const { summary, met, changed } = recapOf(at(4), [], 4);
    expect(summary).toMatch(/^Sir Henry arrives with a warning.*Cartwright.*Times\.$/);
    expect(met.map((e) => e.name).sort()).toEqual(["Cartwright", "The man in the cab", "The sender of the warning"]);
    expect(changed.map(({ entry, text }) => [entry.name, text])).toEqual([
      ["Sir Henry Baskerville", "Is set on going to Baskerville Hall, whatever the danger."],
      ["Sherlock Holmes", "Ran after the cab, but it got away."],
    ]);
  });

  it("says no more than the reader has read", () => {
    const { summary, met } = recapOf(at(4, 6000), [], 4);
    expect(summary).toMatch(/Times\.$/);
    expect(summary).not.toMatch(/boot|cab/);
    expect(met.map((e) => e.name)).toEqual(["The sender of the warning"]);
    expect(recapOf(at(3), [], 4)).toEqual({ summary: "", met: [], changed: [], kept: [] });
  });

  it("puts finding out who someone is before anything else about them", () => {
    const guide = at(4);
    const holmes = guide.characters.find((e) => e.name === "Sherlock Holmes")!;
    guide.reveals.push({ chapter: 4, at: 9, from: "The stranger", into: holmes.name, entryId: holmes.id });
    expect(recapOf(guide, [], 4).changed[0]).toEqual({
      entry: holmes,
      text: "The stranger and Sherlock Holmes are the same.",
    });
  });

  it("finds what was kept from the chapter, in the order of the book", () => {
    const note = (id: string, chapter: number, start: number, more: Partial<Note> = {}): Note => ({
      ...{ id, bookId: "b", chapter, start, end: start + 5, quote: id, text: "", createdAt: 0 },
      ...more,
    });
    const notes = [
      note("late", 2, 50),
      note("other", 3, 1),
      note("early", 2, 5, { text: "Why?" }),
      note("loose", 2, 0, { quote: "", loose: true, text: "About the book" }),
      note("far", 1, 1, { more: [{ chapter: 2, start: 20, end: 25, quote: "again" }] }),
    ];
    const empty = { characters: [], places: [], reveals: [], ties: [], story: [] };
    const recap = recapOf(empty, notes, 2);
    expect(recap.kept.map((k) => [k.id, k.quote, k.text])).toEqual([
      ["early", "early", "Why?"],
      ["far", "again", ""],
      ["late", "late", ""],
    ]);
    expect(worthPausing(recap)).toBe(true);
    expect(worthPausing(recapOf(empty, notes, 9))).toBe(false);
  });
});

it("says how long the next chapter takes", () => {
  expect([100, 1000, 14000, 65000].map((n) => timeFor(n, 1000))).toEqual([
    "Under a minute",
    "About a minute",
    "About 14 minutes",
    "About 1 hr 5 min",
  ]);
});

it("knows an iPhone or iPad, and whether it was opened from the Home Screen", () => {
  const iphone = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) Safari/604.1";
  const mac = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15";
  expect(whereIs(iphone, 5, false)).toBe("safari");
  expect(whereIs(iphone, 5, true)).toBe("home-screen");
  expect(whereIs(mac, 5, false)).toBe("safari");
  expect(whereIs(mac, 0, true)).toBe("elsewhere");
});
