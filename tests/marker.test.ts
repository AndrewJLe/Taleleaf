import "fake-indexeddb/auto";
import Dexie from "dexie";
import { expect, it } from "vitest";
import { later, reached } from "@/lib/marker";

const lengths = [100, 50, 80];

it("counts reading on from the marker, but not skipping ahead", () => {
  const marker = { chapter: 1, offset: 20 };
  expect(reached(marker, { chapter: 0, offset: 99 }, lengths)).toBe(true);
  expect(reached(marker, { chapter: 1, offset: 20 }, lengths)).toBe(true);
  expect(reached(marker, { chapter: 1, offset: 21 }, lengths)).toBe(false);
  expect(reached(marker, { chapter: 2, offset: 0 }, lengths)).toBe(false);
});

it("moves into the next chapter only from the end of this one", () => {
  const end = { chapter: 1, offset: 50 };
  expect(reached(end, { chapter: 2, offset: 0 }, lengths)).toBe(true);
  expect(reached(end, { chapter: 2, offset: 1 }, lengths)).toBe(false);
  expect(reached({ chapter: 0, offset: 100 }, { chapter: 2, offset: 0 }, lengths)).toBe(false);
});

it("picks the later of two places", () => {
  expect(later({ chapter: 1, offset: 5 }, { chapter: 0, offset: 90 })).toEqual({ chapter: 1, offset: 5 });
  expect(later({ chapter: 1, offset: 5 }, { chapter: 1, offset: 9 })).toEqual({ chapter: 1, offset: 9 });
});

it("starts the marker at the saved place for books added before it existed", async () => {
  const old = new Dexie("taleleaf");
  old.version(2).stores({ books: "id, addedAt, lastReadAt", texts: "bookId", notes: "id, bookId" });
  await old
    .table("books")
    .add({ id: "a", title: "T", chapterLengths: [9], place: { chapter: 0, offset: 4 }, addedAt: 1 });
  old.close();
  const { db } = await import("@/lib/db");
  expect((await db.books.toArray())[0]?.marker).toEqual({ chapter: 0, offset: 4 });
});
