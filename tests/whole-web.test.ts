import { readFile } from "node:fs/promises";
import { beforeAll, describe, expect, it } from "vitest";
import { chapterNames } from "@/lib/chapter-names";
import { parseEpub } from "@/lib/epub";
import { type Guide, guideAt } from "@/lib/guide";
import { type Extras, SAMPLE } from "@/lib/sample";
import { tell, type Told } from "@/lib/story";
import { chapterLength } from "@/lib/text";
import type { Chapter, Place } from "@/lib/types";
import { BOX } from "@/lib/web";
import { arrangeWeb, columnsIn, drawWeb, wholeWeb } from "@/lib/whole-web";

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
  const told = tell(guide, chapters, marker, names);
  return { guide, told, web: wholeWeb(guide, told) };
}

describe("the sample's whole story", () => {
  it("has everyone met so far, once each", () => {
    const { told, web } = at({ chapter: 4, offset: chapterLength(chapters[4]!) });
    const shown = [...web.people, ...web.alone].map((p) => p.id);
    expect([...shown].sort()).toEqual(told.people.map((p) => p.id).sort());
    expect(web.more).toBe(0);
    expect(new Set(web.lines.flat()).size).toBe(web.people.length);
  });

  it("holds nobody and no connection from past the marker, wherever it is", () => {
    for (const part of extras.guide) {
      for (const { at: offset } of part.ties ?? []) {
        for (const marker of [offset - 1, offset].map((o) => ({ chapter: part.chapter, offset: o }))) {
          const { told, web } = at(marker);
          const passed = (chapter: number, o: number) =>
            chapter < marker.chapter || (chapter === marker.chapter && o <= marker.offset);
          const reached = new Set(
            extras.guide.flatMap((p) =>
              (p.ties ?? []).filter((t) => passed(p.chapter, t.at)).map((t) => [t.a, t.b].sort().join()),
            ),
          );
          const drawn = web.lines.map((line) => line.map((i) => web.people[i]!.id).sort().join());
          const met = new Set(told.people.map((p) => p.id));
          // A connection can be reached just before the name of whoever it's with. It waits for them.
          const due = [...reached].filter((ids) => ids.split(",").every((id) => met.has(id)));
          expect([...drawn].sort()).toEqual(due.sort());
          expect([...web.people, ...web.alone].every((p) => met.has(p.id))).toBe(true);
        }
      }
    }
  });
});

const tie = { ofA: "", ofB: "", at: 0, chapter: 0 };

it("starts with those the story says most about, and only lines between them", () => {
  const ids = Array.from({ length: 10 }, (_, i) => `e${i}`);
  const guide = { ties: ids.slice(1).map((b, i) => ({ a: ids[i]!, b, ...tie })) } as Guide;
  const told = { people: ids.map((id, i) => ({ id, weight: i })) } as Told;
  const { people, lines, more } = wholeWeb(guide, told, 4);
  expect(people.map((p) => p.id)).toEqual(["e9", "e8", "e7", "e6"]);
  expect(lines).toHaveLength(3);
  expect(more).toBe(6);
  // Two over isn't worth leaving anyone out for.
  expect(wholeWeb(guide, told, 8).more).toBe(0);
});

it("draws one line between two people however often their connection changes, and none to nobody", () => {
  const ties = [
    { a: "e1", b: "e2", ...tie },
    { a: "e2", b: "e1", ...tie, chapter: 1 },
    { a: "e1", b: "e1", ...tie },
    { a: "e1", b: "gone", ...tie },
  ];
  const told = { people: ["e1", "e2", "e3"].map((id) => ({ id, weight: 0 })) } as Told;
  const { lines, alone } = wholeWeb({ ties } as Guide, told);
  expect(lines).toEqual([[0, 1]]);
  expect(alone.map((p) => p.id)).toEqual(["e3"]);
});

/** A made-up cast, where a few people know many others, as in a novel. */
function cast(count: number): [number, number][] {
  const lines = new Map<string, [number, number]>();
  for (let i = 1; i < count; i++) {
    for (const j of [Math.floor(i / 4), (i * 7) % Math.max(1, Math.min(i, 9))]) if (i !== j) lines.set(`${j} ${i}`, [j, i]);
  }
  return [...lines.values()];
}

it("fits any number of people without any two touching, from the narrowest phone up", () => {
  for (const width of [280, 358, 760]) {
    for (const count of [1, 2, 3, 7, 12, 24, 60]) {
      const lines = cast(count);
      const { points, room, height, paths } = drawWeb(arrangeWeb(count, lines, columnsIn(width)), lines, width);
      expect(points).toHaveLength(count);
      expect(paths).toHaveLength(lines.length);
      expect(paths.join()).not.toContain("NaN");
      points.forEach((a, i) => {
        const label = `${count} in ${width}`;
        expect(a.x, label).toBeGreaterThanOrEqual(room / 2 - 0.01);
        expect(a.x, label).toBeLessThanOrEqual(width - room / 2 + 0.01);
        expect(a.y + BOX.below, label).toBeLessThanOrEqual(height + 0.01);
        for (const b of points.slice(i + 1)) {
          expect(Math.abs(a.x - b.x) >= room || Math.abs(a.y - b.y) >= BOX.above + BOX.below, label).toBe(true);
        }
      });
    }
  }
});

it("puts two groups who don't know each other in the same picture, with no lines crossed", () => {
  const lines: [number, number][] = [
    [0, 1],
    [1, 2],
    [0, 2],
    [3, 4],
  ];
  const spots = arrangeWeb(5, lines, 6);
  // Everyone stands next to those they know.
  for (const [a, b] of lines) {
    expect(Math.hypot((spots[a]!.x - spots[b]!.x) / 2, spots[a]!.y - spots[b]!.y)).toBeLessThan(1.2);
  }
});

it("gives the same picture every time, quickly enough not to be noticed", () => {
  const lines = cast(60);
  const start = performance.now();
  const spots = arrangeWeb(60, lines, 6);
  // It's a fraction of this, but tests can share a slow computer.
  expect(performance.now() - start).toBeLessThan(3000);
  expect(arrangeWeb(60, lines, 6)).toEqual(spots);
});
