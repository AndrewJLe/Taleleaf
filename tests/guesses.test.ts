// @vitest-environment node
import "fake-indexeddb/auto";
import { expect, it } from "vitest";
import { db } from "@/lib/db";
import { inOrder, isSealed, openGuesses, sealGuess } from "@/lib/guesses";
import type { Book } from "@/lib/types";

const book = (read: number, finished?: boolean): Book => ({
  id: "b",
  title: "T",
  author: "A",
  chapterLengths: [100],
  place: { chapter: 0, offset: read },
  marker: { chapter: 0, offset: read },
  addedAt: 1,
  lastReadAt: 1,
  ...(finished !== undefined && { finished }),
});

it("keeps a guess sealed until the book is finished", async () => {
  const guess = await sealGuess("b", { chapter: 0, offset: 50 }, "The butler");
  expect(isSealed(guess, book(50))).toBe(true);
  expect(isSealed(guess, book(100))).toBe(false);
  // Done with before its last page.
  expect(isSealed(guess, book(50, true))).toBe(false);
});

it("leaves opened guesses open when a book is read again, and seals new ones", async () => {
  await db.guesses.clear();
  await sealGuess("b", { chapter: 0, offset: 50 }, "The butler");
  const other = await sealGuess("other", { chapter: 0, offset: 50 }, "The cook");
  await openGuesses("b", 7);
  await sealGuess("b", { chapter: 0, offset: 10 }, "The dog");
  const again = book(60, false);
  const all = inOrder(await db.guesses.where("bookId").equals("b").toArray());
  expect(all.map((g) => [g.text, isSealed(g, again)])).toEqual([
    ["The dog", true],
    ["The butler", false],
  ]);
  await openGuesses("b", 9);
  expect((await db.guesses.get(all[1]!.id))?.openedAt).toBe(7);
  expect((await db.guesses.get(other.id))?.openedAt).toBeUndefined();
});
