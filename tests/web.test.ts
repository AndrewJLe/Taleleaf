import { readFile } from "node:fs/promises";
import { beforeAll, describe, expect, it } from "vitest";
import { chapterNames } from "@/lib/chapter-names";
import { parseEpub } from "@/lib/epub";
import { type Guide, guideAt } from "@/lib/guide";
import { type Extras, SAMPLE } from "@/lib/sample";
import { linksOf, tell, type Told } from "@/lib/story";
import { chapterLength } from "@/lib/text";
import type { Chapter, Place } from "@/lib/types";
import { BOX, layOut, lineAcross, webOf } from "@/lib/web";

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
  const web = (name: RegExp) => webOf(guide, told, told.people.find((p) => name.test(p.name))!.id);
  return { guide, told, web };
}
const end = (chapter: number) => ({ chapter, offset: chapterLength(chapters[chapter]!) });

describe("the sample's webs", () => {
  it("has everyone someone is connected to, and who among them is connected", () => {
    const { ring, across, more } = at(end(4)).web(/Henry/);
    const names = ring.map((r) => r.person.name);
    expect([...names].sort()).toEqual([
      "Dr. James Mortimer",
      "Rodger Baskerville",
      "Sherlock Holmes",
      "Sir Charles Baskerville",
      "The man in the cab",
      "The sender of the warning",
    ]);
    expect(across.map((line) => line.map((i) => names[i]).sort().join(" + ")).sort()).toEqual([
      "Dr. James Mortimer + Sherlock Holmes",
      "Dr. James Mortimer + Sir Charles Baskerville",
      "Rodger Baskerville + Sir Charles Baskerville",
      "Sherlock Holmes + The man in the cab",
    ]);
    // They're all beside each other, so no two lines cross.
    expect(across.every(([a, b]) => b - a === 1 || b - a === ring.length - 1)).toBe(true);
    expect(more).toBe(0);
  });

  it("holds nobody and nothing from past the marker, wherever it is", () => {
    for (const part of extras.guide) {
      for (const { at: offset } of part.ties ?? []) {
        for (const marker of [offset - 1, offset].map((o) => ({ chapter: part.chapter, offset: o }))) {
          const { guide, told } = at(marker);
          const reached = extras.guide.flatMap((p) =>
            (p.ties ?? []).filter((t) => p.chapter < marker.chapter || (p.chapter === marker.chapter && t.at <= marker.offset)),
          );
          const isReached = (a: string, b: string) =>
            reached.some((t) => (t.a === a && t.b === b) || (t.a === b && t.b === a));
          for (const { id } of told.people) {
            const { ring, across } = webOf(guide, told, id);
            expect(ring.every((r) => isReached(id, r.person.id))).toBe(true);
            expect(across.every(([a, b]) => isReached(ring[a]!.person.id, ring[b]!.person.id))).toBe(true);
          }
        }
      }
    }
    expect(at(end(3)).web(/Henry/).ring.map((r) => r.person.name)).not.toContain("The man in the cab");
  });
});

it("keeps those the story says most about when there are too many", () => {
  const ids = Array.from({ length: 14 }, (_, i) => `e${i}`);
  const tie = { ofA: "", ofB: "", at: 0, chapter: 0 };
  const guide = { ties: ids.slice(1).map((b) => ({ a: "e0", b, ...tie })) } as Guide;
  const told = { people: ids.map((id, i) => ({ id, weight: i })) } as Told;
  const { ring, more } = webOf(guide, told, "e0");
  expect(linksOf(guide, "e0")).toHaveLength(13);
  expect(ring.map((r) => r.person.id).sort()).toEqual(ids.slice(4).sort());
  expect(more).toBe(3);
});

it("fits any number of people without any two touching, from the narrowest phone up", () => {
  for (const width of [280, 320, 358, 480, 560, 900]) {
    for (let count = 2; count <= 10; count++) {
      const layout = layOut(count, width);
      const all = [layout.middle, ...layout.points];
      expect(layout.points).toHaveLength(count);
      all.forEach((a, i) => {
        expect(a.x).toBeGreaterThanOrEqual(layout.room / 2 - 0.01);
        expect(a.x).toBeLessThanOrEqual(width - layout.room / 2 + 0.01);
        expect(a.y).toBeGreaterThanOrEqual(BOX.above - 0.01);
        expect(a.y).toBeLessThanOrEqual(layout.height - BOX.below + 0.01);
        for (const b of all.slice(i + 1)) {
          expect(
            Math.abs(a.x - b.x) >= layout.room || Math.abs(a.y - b.y) >= BOX.above + BOX.below,
            `${count} in ${width}`,
          ).toBe(true);
        }
      });
      expect(layout.height, `${count} in ${width}`).toBeLessThan(1000);
    }
  }
});

it("bends a line between two on opposite sides round whoever is in the middle", () => {
  const layout = layOut(4, 560);
  expect(lineAcross(layout, 0, 1)).not.toContain("Q");
  const [, ax, ay, bx, by, cx, cy] = /M(\S+) (\S+)Q(\S+) (\S+) (\S+) (\S+)/.exec(lineAcross(layout, 0, 2))!.map(Number);
  const half = { x: (ax! + 2 * bx! + cx!) / 4, y: (ay! + 2 * by! + cy!) / 4 };
  expect(Math.hypot(half.x - layout.middle.x, half.y - layout.middle.y)).toBeGreaterThan(BOX.width / 2);
});
