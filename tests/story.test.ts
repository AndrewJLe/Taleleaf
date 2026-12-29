import { readFile } from "node:fs/promises";
import { beforeAll, describe, expect, it } from "vitest";
import { chapterNames } from "@/lib/chapter-names";
import { parseEpub } from "@/lib/epub";
import { guideAt } from "@/lib/guide";
import { type Extras, SAMPLE } from "@/lib/sample";
import { arrange, type Cast, initial, linksOf, placesIn, roleOf, sortName, splitName, tell } from "@/lib/story";
import { chapterLength } from "@/lib/text";
import type { Chapter, Place } from "@/lib/types";

let chapters: Chapter[];
let extras: Extras;
beforeAll(async () => {
  chapters = (await parseEpub(new Blob([await readFile(`public${SAMPLE.file}`)]))).chapters;
  extras = JSON.parse(await readFile(`public${SAMPLE.extras}`, "utf8")) as Extras;
});

function at(marker: Place) {
  const guide = guideAt(extras.guide, marker);
  const names = chapterNames(
    chapters.map((c) => c.title),
    "The Hound of the Baskervilles",
    marker.chapter,
    "roman",
  );
  const story = tell(guide, chapters, marker, names);
  const find = (name: RegExp) => [...story.people, ...story.places].find((e) => name.test(e.name))!;
  return { guide, story, find };
}
const end = (chapter: number) => ({ chapter, offset: chapterLength(chapters[chapter]!) });

describe("the sample's people, places and story", () => {
  it("follows the marker", () => {
    const one = at(end(1));
    expect(one.story.people.map((p) => p.name).sort()).toEqual(["Dr. James Mortimer", "Dr. Watson", "Sherlock Holmes"]);
    expect(roleOf(one.find(/Mortimer/))).toBe("A country doctor from Dartmoor");
    const four = at(end(4));
    expect(roleOf(four.find(/Mortimer/))).toBe("Sir Charles’s friend and doctor");
    expect(four.story.chapters.map((c) => c.number)).toEqual(["I", "II", "III", "IV"]);
    expect(four.story.chapters[3]).toMatchObject({
      name: "Sir Henry Baskerville",
      summary: expect.stringMatching(/warning/) as string,
    });
    expect(four.story.ahead).toBe(11);
  });

  it("knows where people were last seen, and who has died", () => {
    const { story, find } = at(end(4));
    const where = (name: RegExp) => story.places.find((p) => p.id === find(name).last?.place)?.name;
    expect(where(/Henry/)).toBe("Regent Street");
    expect(where(/Barrymore/)).toBe("Baskerville Hall");
    expect(where(/sender/)).toBeUndefined();
    expect(find(/Charles/).died).toBe(2);
  });

  it("says how people are connected from both sides, and how that has changed", () => {
    const { guide, story, find } = at(end(4));
    const of = (name: RegExp, other: RegExp) => linksOf(guide, find(name).id).find((l) => l.id === find(other).id);
    expect(of(/Henry/, /Charles/)?.how).toBe("Henry’s uncle");
    expect(of(/Charles/, /Henry/)?.how).toBe("Sir Charles’s nephew");
    expect(of(/Holmes/, /Mortimer/)).toMatchObject({
      how: "Came to Holmes for help",
      before: { how: "Called while Holmes was out", chapter: 1 },
    });
    expect(of(/Henry/, /Mortimer/)).toMatchObject({ how: "Took Sir Henry to Holmes", before: null });
    expect(placesIn(story, 4).main?.name).toBe("Regent Street");
    expect(placesIn(story, 1).main).toBeNull();
  });

  it("counts a chapter if someone is named in it, but not on a family name alone", () => {
    const { find } = at(end(4));
    expect(find(/Holmes/).chapters).toEqual([1, 2, 3, 4]);
    // The legend in Chapter II has another Rodger, long before anyone has heard of this one.
    expect(find(/Rodger/).chapters).toEqual([3]);
    expect(find(/cab/).chapters).toEqual([4]);
  });

  it("never says his, her or their about someone who isn't there", () => {
    const { story } = at(end(4));
    for (const entry of [...story.people, ...story.places]) {
      expect(entry.role, entry.name).toBeDefined();
      expect(entry.role).not.toMatch(/\b(his|her|their|him|them)\b/i);
    }
  });
});

it("looks people up under their own name", () => {
  expect(["Mr. Darcy", "The man in the cab", "Dr. James Mortimer", "Old Mr. Darcy", "Elizabeth"].map(sortName)).toEqual(
    ["Darcy", "man in the cab", "Mortimer", "Darcy", "Elizabeth"],
  );
  expect(splitName("Chapter IV: The Storm")).toEqual({ number: "IV", name: "The Storm" });
  expect(splitName("Chapter 7")).toEqual({ number: "7", name: "Chapter 7" });
  expect(splitName("The Storm")).toEqual({ number: "", name: "The Storm" });
});

describe("putting people in order", () => {
  const person = (name: string, chapters: number[], real = true, weight = chapters.length): Cast => ({
    id: name,
    kind: "character",
    name,
    names: [{ text: name, at: 0, chapter: 0, real }],
    alsoKnownAs: [],
    facts: [],
    deeds: new Map(),
    seen: [],
    last: null,
    chapters,
    mentions: weight,
    weight,
  });
  const cast = [
    person("Mr. Zed", [1, 2, 3]),
    person("Anna", [3, 9], true, 8),
    person("The stranger", [4], false),
    person("Bo", [1]),
  ];
  const names = (groups: ReturnType<typeof arrange>) => groups.map((g) => [g.name, ...g.items.map((i) => i.name)]);

  it("sorts each way", () => {
    expect(names(arrange(cast, "mentioned"))).toEqual([["", "Anna", "Mr. Zed", "The stranger", "Bo"]]);
    expect(names(arrange(cast, "az"))).toEqual([["", "Anna", "Bo", "The stranger", "Mr. Zed"]]);
    expect(names(arrange(cast, "met"))).toEqual([["", "Mr. Zed", "Bo", "Anna", "The stranger"]]);
    const byChapter = (list: Cast[]) => arrange(list, "recent").map((g) => [g.chapter, ...g.items.map((i) => i.name)]);
    expect(byChapter(cast)).toEqual([
      [9, "Anna"],
      [4, "The stranger"],
      [3, "Mr. Zed"],
      [1, "Bo"],
    ]);
    // Being talked about later isn't being seen.
    const gone = { ...person("Hugo", [2, 5, 9]), last: { place: "moor", chapter: 2 } };
    const busy = {
      ...person("Barrymore", [2, 9]),
      last: { place: "hall", chapter: 2 },
      deeds: new Map([[7, "Packs"]]),
    };
    expect(byChapter([gone, person("Rodger", [3, 9]), busy])).toEqual([
      [7, "Barrymore"],
      [2, "Hugo"],
      [undefined, "Rodger"],
    ]);
    expect(cast.map(initial)).toEqual(["Z", "A", "?", "B"]);
  });

  it("folds away those barely mentioned, in a large cast", () => {
    const many = Array.from({ length: 25 }, (_, i) => person(`P${i}`, i < 5 ? [1] : [1, 2]));
    expect(arrange(many, "mentioned").map((g) => [g.name, g.items.length, !!g.shut])).toEqual([
      ["", 20, false],
      ["Barely mentioned", 5, true],
    ]);
  });
});
