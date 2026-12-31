import { expect, test } from "vitest";
import { mostWanted } from "@/spring/stage";

const spot = (name: string, layer: number, rank: number, called: number) => ({ name, layer, rank, called });
const wins = (...all: ReturnType<typeof spot>[]) => mostWanted(all)?.name;

test("Spring goes where he's wanted most", () => {
  expect(wins()).toBeUndefined();
  // A box being written in, over the panel it's in and the side of the page.
  expect(wins(spot("page", 1, 0, 9), spot("ask", 1, 1, 8), spot("note", 1, 3, 2))).toBe("note");
  // Of two notes being written, the one that was last turned to.
  expect(wins(spot("new", 1, 3, 4), spot("edit", 1, 3, 5))).toBe("edit");
  expect(wins(spot("new", 1, 3, 6), spot("edit", 1, 3, 5))).toBe("new");
  // What's covered can't have him, whatever's going on there.
  expect(wins(spot("note", 1, 3, 9), spot("story world", 2, 1, 1))).toBe("story world");
  expect(wins(spot("note", 2, 3, 9), spot("recap", 3, 1, 1))).toBe("recap");
});
