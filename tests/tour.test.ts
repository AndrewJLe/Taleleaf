import { readFile } from "node:fs/promises";
import { beforeAll, expect, it } from "vitest";
import { cardFor, readPage, TOUR, WHO, type WhoId } from "@/components/tour/pages";
import { parseEpub } from "@/lib/epub";

let chapter = "";
beforeAll(async () => {
  const file = await readFile("public/samples/hound-of-the-baskervilles.epub");
  const book = await parseEpub(new File([new Uint8Array(file)], "hound.epub"));
  chapter = JSON.stringify(book.chapters.find((c) => JSON.stringify(c).includes("Penang lawyer")));
  chapter = chapter
    .replace(/\\"/g, '"')
    .replace(/[\u2060\u00a0]/g, " ")
    .replace(/\s+/g, " ");
});

it("shows pages as the book has them", () => {
  for (const page of TOUR) {
    for (const { paragraphs } of [readPage(page)]) {
      for (const pieces of paragraphs) {
        const text = pieces.map((p) => p.before + p.text + p.after).join(" ");
        expect(chapter).toContain(text);
      }
    }
  }
});

it("learns each thing from words on its own page, in order", () => {
  for (const page of TOUR) {
    const { sources, length } = readPage(page);
    expect(sources).toHaveLength(page.facts.length + 1);
    expect(sources[0]!.last).toBeLessThan(sources[1]!.last);
    for (const { first, last } of sources) expect(first <= last && last <= length).toBe(true);
    const defined = readPage(page)
      .paragraphs.flat()
      .filter((p) => p.define);
    expect(defined.map((p) => p.text)).toEqual([page.word.word]);
  }
});

it("never says more on a card than its page has reached", () => {
  expect(cardFor("mortimer", 0).name).toBe("James Mortimer");
  expect(cardFor("mortimer", 1).name).toBe("Dr. Mortimer");
  expect(cardFor("mortimer", 1).facts).toHaveLength(2);
  TOUR.forEach((page, i) => {
    const named = readPage(page)
      .paragraphs.flat()
      .flatMap((p) => p.who ?? []);
    for (const id of new Set<WhoId>([...page.met, ...named, ...page.facts.map((f) => f.who)])) {
      expect(page.met).toContain(id);
      expect(WHO[id].known[0]!.from).toBeLessThanOrEqual(i);
      expect(cardFor(id, i).facts.length).toBeGreaterThan(0);
    }
  });
});
