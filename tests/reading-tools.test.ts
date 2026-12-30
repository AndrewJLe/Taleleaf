import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { parseEpub } from "@/lib/epub";
import { toMarkdown, toPlain, toWord } from "@/lib/export-notes";
import { search } from "@/lib/search";
import { sentencesFrom } from "@/lib/sentences";
import { learn, timeLeft, USUAL } from "@/lib/speed";
import { allThemes, inksOf } from "@/lib/themes";
import { chapterText, slice } from "@/lib/text";
import type { Chapter, Note } from "@/lib/types";

const chapter = (...lines: string[]): Chapter => ({
  title: "",
  blocks: lines.map((text) => ({ kind: "paragraph", text, marks: [] })),
});

describe("search", () => {
  const book = [chapter("Mr.\u2060 Holmes saw the Café."), chapter("“It’s Holmes,” she said.", "Holmes dies.")];
  const all = { chapter: 9, offset: 0 };
  it("ignores capitals, accents, curly quotes and unseen characters", () => {
    expect(search(book, "mr. holmes", all).found.map((f) => f.match)).toEqual(["Mr.\u2060 Holmes"]);
    expect(search(book, "cafe", all).found[0]?.match).toBe("Café");
    expect(search(book, "it's", all).found[0]?.match).toBe("It’s");
  });
  it("never goes past where the reader is", () => {
    const { found } = search(book, "holmes", { chapter: 1, offset: 20 });
    expect(found.map((f) => [f.chapter, f.start])).toEqual([
      [0, 5],
      [1, 6],
    ]);
    // Not even in the words around a match.
    expect(found[1]!.after).toBe(",” she s");
    expect(search(book, "dies", { chapter: 1, offset: 20 }).found).toEqual([]);
  });
  it("finds nothing for nothing", () => expect(search(book, "  ", all).found).toEqual([]));
});

it("learns a reading speed from reading, and not from jumps or pages left open", () => {
  expect(learn(USUAL, 1000, 60_000)).toBeLessThan(USUAL);
  expect(learn(USUAL, 1000, 30 * 60_000)).toBe(USUAL);
  expect(learn(USUAL, 1000, 2000)).toBe(USUAL);
  expect(learn(USUAL, 50_000, 60_000)).toBe(USUAL);
  expect([timeLeft(100, 1350), timeLeft(13_500, 1350), timeLeft(100_000, 1350)]).toEqual([
    "under a minute left",
    "10 min left",
    "1 hr 14 min left",
  ]);
});

it("cuts out part of a chapter with its styling", () => {
  const whole = chapter("One two three", "Four five");
  whole.blocks[0]!.marks = [{ start: 4, end: 13, kind: "em" }];
  const part = slice(whole, 8, 18);
  expect(chapterText(part)).toBe("three\nFour");
  expect(part.blocks[0]!.marks).toEqual([{ start: 0, end: 5, kind: "em" }]);
});

it("reads aloud in sentences, from the one a place is in", () => {
  const text = "Dr. Mortimer came in. “Sit down!” said Holmes.\n* * *\nHe sat.";
  const said = (offset: number) => sentencesFrom(text, offset).map((s) => text.slice(s.start, s.end));
  expect(said(0)).toEqual(["Dr. Mortimer came in.", "“Sit down!”", "said Holmes.", "He sat."]);
  expect(said(25)[0]).toBe("“Sit down!”");
  // Carrying on from the end of one gives the next, even where a line ends.
  const all = sentencesFrom(text, 0);
  for (const [i, { end }] of all.entries()) expect(sentencesFrom(text, end)[0]).toEqual(all[i + 1]);
});

it("keeps what readers did with their colours before there were themes", () => {
  const themes = allThemes(
    [],
    [
      { id: "yellow", name: "Clues", on: true, changedAt: 1 },
      { id: "purple", name: "", on: true, changedAt: 1 },
      { id: "red", name: "", on: false, changedAt: 1 },
    ],
  );
  const classic = themes.find((t) => t.id === "classic")!;
  expect(inksOf(classic).map((i) => i.name)).toEqual(["Yellow", "Green", "Blue", "Pink", "Purple"]);
});

it("exports notes", async () => {
  const note = { id: "1", bookId: "b", chapter: 0, start: 0, end: 3, createdAt: 0 };
  const notebook = {
    title: "A Book",
    author: "Ann",
    tagsOf: () => ["fish"],
    chapters: [
      { name: "One", notes: [{ ...note, quote: "Fish & <chips>", color: "yellow", text: "Mine\nstill" } as Note] },
    ],
  };
  expect(toMarkdown(notebook)).toBe("# A Book\n\n*Ann*\n\n## One\n\n> Fish & <chips>\n\nMine\nstill\n\n*#fish*\n");
  expect(toPlain(notebook)).toContain("“Fish & <chips>”\nMine");
  expect(toPlain(notebook)).toContain("#fish");
  const zip = await JSZip.loadAsync(await (await toWord(notebook)).arrayBuffer());
  const xml = await zip.file("word/document.xml")!.async("string");
  expect(xml).toContain("Fish &amp; &lt;chips&gt;");
  expect(new DOMParser().parseFromString(xml, "application/xml").querySelector("parsererror")).toBeNull();
});

it("keeps footnotes without changing where anything is in the text", async () => {
  const zip = new JSZip();
  const page = (body: string) =>
    `<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title/></head><body>${body}</body></html>`;
  zip.file("META-INF/container.xml", `<container><rootfiles><rootfile full-path="b.opf"/></rootfiles></container>`);
  zip.file(
    "b.opf",
    `<package><metadata/><manifest><item id="a" href="a.xhtml"/><item id="n" href="n.xhtml"/></manifest><spine><itemref idref="a"/></spine></package>`,
  );
  zip.file(
    "a.xhtml",
    page(
      `<p>First.</p><p>A yew alley<a epub:type="noteref" href="n.xhtml#n1">1</a> and a moor<a href="n.xhtml#n2"><sup>2</sup></a>. See <a href="#top">4</a>.</p>`,
    ),
  );
  zip.file(
    "n.xhtml",
    page(
      `<ol><li id="n1"><p>A walk between hedges. <a href="a.xhtml">↩</a></p></li></ol><p><a id="n2">2.</a> Wild land.</p>`,
    ),
  );
  const book = await parseEpub(new Blob([await zip.generateAsync({ type: "arraybuffer" })]));
  const text = chapterText(book.chapters[0]!);
  expect(text).toBe("First.\nA yew alley and a moor2. See 4.");
  expect(
    book.extras!.footnotes.map((f) => [f.mark, text.slice(0, f.start).slice(-5), f.end - f.start, f.text]),
  ).toEqual([
    ["1", "alley", 0, "A walk between hedges."],
    ["2", " moor", 1, "Wild land."],
  ]);
});
