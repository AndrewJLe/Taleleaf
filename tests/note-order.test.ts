import { expect, it } from "vitest";
import { stack, whichFit } from "@/lib/beside";
import { inMyOrder, rankAll } from "@/lib/note-order";
import type { Note } from "@/lib/types";

const note = (id: string, start: number, rank?: number): Note => ({
  id,
  bookId: "b",
  chapter: 0,
  start,
  end: start + 1,
  quote: "x",
  text: id,
  createdAt: 0,
  ...(rank !== undefined && { rank }),
});
const ids = (notes: Note[]) => notes.map((n) => n.id).join("");
/** Moves a note, saves only what `rankAll` says to, and reads the list back. */
function move(notes: Note[], id: string, to: number) {
  const shown = inMyOrder(notes);
  const next = shown.filter((n) => n.id !== id);
  next.splice(
    to,
    0,
    shown.find((n) => n.id === id)!,
  );
  const changed = rankAll(next, id);
  return { notes: notes.map((n) => changed.find((c) => c.id === n.id) ?? n), changed: changed.length };
}

it("starts in the book's order and keeps what the reader does with it", () => {
  let notes = [note("c", 3), note("a", 1), note("b", 2)];
  expect(ids(inMyOrder(notes))).toBe("abc");
  notes = move(notes, "c", 0).notes;
  expect(ids(inMyOrder(notes))).toBe("cab");
  const second = move(notes, "c", 1);
  expect(ids(inMyOrder(second.notes))).toBe("acb");
  // Later moves only save the note that moved.
  expect(second.changed).toBe(1);
});

it("puts a new note after the one before it in the book", () => {
  const notes = [note("a", 1, 3000), note("b", 3, 1000), note("c", 5, 2000)];
  expect(ids(inMyOrder(notes))).toBe("bca");
  expect(ids(inMyOrder([...notes, note("n", 4)]))).toBe("bnca");
  expect(ids(inMyOrder([...notes, note("n", 0)]))).toBe("nbca");
  expect(ids(inMyOrder([...notes, note("n", 6), note("m", 7)]))).toBe("bcnma");
});

it("still works after being moved back and forth many times", () => {
  let notes = [note("a", 1), note("b", 2), note("c", 3)];
  for (let i = 0; i < 200; i++) notes = move(notes, i % 2 ? "a" : "c", 1).notes;
  for (const [id, to] of [
    ["b", 0],
    ["c", 1],
    ["a", 2],
  ] as const)
    notes = move(notes, id, to).notes;
  expect(ids(inMyOrder(notes))).toBe("bca");
});

it("keeps notes beside their words without overlapping or leaving the page", () => {
  const box = (top: number, height: number) => ({ top, height });
  expect(stack([box(0, 50), box(200, 50)])).toEqual([0, 200]);
  expect(stack([box(0, 50), box(20, 50), box(30, 50)])).toEqual([0, 60, 120]);
  // The last one is low on the page, so it and the one above move up.
  expect(stack([box(0, 50), box(400, 80), box(450, 80)], 500)).toEqual([0, 330, 420]);
  expect(whichFit([100, 100, 100], 30, 1000)).toEqual([true, true, true]);
  expect(whichFit([100, 100, 100], 30, 260)).toEqual([true, true, false]);
  expect(whichFit([100, 100, 100], 30, 50)).toEqual([false, false, false]);
});
