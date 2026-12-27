import "fake-indexeddb/auto";
import { beforeEach, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { isFull } from "@/lib/storage";
import { combine } from "@/lib/tidy";
import type { Note } from "@/lib/types";

const note = (id: string, start: number): Note => ({
  id,
  bookId: "b",
  chapter: 0,
  start,
  end: start + 5,
  quote: id,
  text: id,
  createdAt: start,
});

beforeEach(() => db.notes.clear());

it("loses nothing if the disk fills up halfway through combining", async () => {
  const notes = [note("a", 0), note("b", 10)];
  await db.notes.bulkAdd(notes);
  // The originals are already gone by the time the combined note is written.
  const put = vi.spyOn(IDBObjectStore.prototype, "put").mockImplementationOnce(() => {
    throw new DOMException("The current transaction exceeded its quota limitations.", "QuotaExceededError");
  });
  const error = await combine(notes, "both", "all").catch((e: unknown) => e);
  put.mockRestore();
  expect(isFull(error)).toBe(true);
  expect(await db.notes.toArray()).toEqual(notes);
  expect((await combine(notes, "both", "all")).after).toHaveLength(1);
});

it("knows a full disk from other failures, even inside another error", () => {
  const inner = new DOMException("x", "QuotaExceededError");
  expect(isFull(Object.assign(new Error("Transaction aborted"), { inner }))).toBe(true);
  expect(isFull(new Error("A note has changed"))).toBe(false);
  expect(isFull(undefined)).toBe(false);
});
