import "fake-indexeddb/auto";
import { beforeEach, expect, it } from "vitest";
import { addBook, db, removeBook, saveReading } from "@/lib/db";
import { blockStarts, chapterLength, progress } from "@/lib/text";
import type { ParsedBook } from "@/lib/types";

const book: ParsedBook = {
  title: "T",
  author: "A",
  cover: null,
  chapters: [
    {
      title: "1",
      blocks: [
        { kind: "paragraph", text: "abcd", marks: [] },
        { kind: "paragraph", text: "efghi", marks: [] },
      ],
    },
    { title: "2", blocks: [{ kind: "paragraph", text: "0123456789", marks: [] }] },
  ],
};

beforeEach(async () => {
  await db.books.clear();
  await db.texts.clear();
});

it("measures places and progress", () => {
  expect(blockStarts(book.chapters[0]!.blocks)).toEqual([0, 5]);
  expect(chapterLength(book.chapters[0]!)).toBe(10);
  expect(progress([10, 10], { chapter: 1, offset: 5 })).toBe(0.75);
  expect(progress([], { chapter: 0, offset: 0 })).toBe(0);
});

it("keeps one copy of a book and remembers the place", async () => {
  const id = await addBook(book);
  await saveReading(id, { place: { chapter: 1, offset: 3 } });
  expect(await addBook(book)).toBe(id);
  expect(await db.books.count()).toBe(1);
  expect((await db.books.get(id))?.place).toEqual({ chapter: 1, offset: 3 });
});

it("keeps the cover out of what every page turn saves", async () => {
  const id = await addBook({ ...book, cover: new Blob(["picture"]) });
  expect(await db.covers.count()).toBe(1);
  expect(JSON.stringify(Object.keys((await db.books.get(id))!))).not.toContain("cover");
  await removeBook(id);
  expect(await db.covers.count()).toBe(0);
});

it("removes the text along with the book", async () => {
  const id = await addBook(book);
  await removeBook(id);
  expect(await db.books.count()).toBe(0);
  expect(await db.texts.count()).toBe(0);
});
