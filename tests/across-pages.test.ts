import { describe, expect, it } from "vitest";
import { beyond, brink, corner } from "@/lib/gestures";
import { within } from "@/lib/selection";
import { reachesEnd, wordAt } from "@/lib/text";

const box = (left: number, top: number, width = 10) => ({ left, top, right: left + width, bottom: top + 30 });
const area = { left: 0, right: 900 };
/** One page of text, from 130 to 770. */
const one = { first: box(130, 100), last: box(660, 640), step: 704 };
/** Two of them side by side, 300 wide. */
const two = { first: box(130, 100), last: box(700, 640), step: 364 };

describe("selecting past the words on the page", () => {
  it("asks for the next page after the last word", () => {
    expect(beyond({ x: 300, y: 700 }, one)).toBe(1);
    expect(beyond({ x: 700, y: 655 }, one)).toBe(1);
    expect(beyond({ x: 400, y: 655 }, one)).toBeNull();
    // Only a little past the end of the line.
    expect(beyond({ x: 674, y: 655 }, one)).toBeNull();
  });

  it("asks for the page before ahead of the first word", () => {
    expect(beyond({ x: 300, y: 80 }, one)).toBe(-1);
    expect(beyond({ x: 100, y: 110 }, one)).toBe(-1);
    expect(beyond({ x: 100, y: 300 }, one)).toBeNull();
  });

  it("isn't put off by a last line as long as the page, or an indented first one", () => {
    expect(beyond({ x: 300, y: 700 }, { ...one, last: box(760, 640) })).toBe(1);
    expect(beyond({ x: 300, y: 700 }, { ...one, first: box(150, 100), last: box(130, 640) })).toBe(1);
  });

  it("goes on to the right-hand page before turning", () => {
    expect(beyond({ x: 300, y: 700 }, two)).toBeNull();
    expect(beyond({ x: 600, y: 700 }, two)).toBe(1);
    expect(beyond({ x: 600, y: 80 }, two)).toBeNull();
    expect(beyond({ x: 300, y: 80 }, two)).toBe(-1);
  });

  it("turns at the side only the way the selection is going", () => {
    const began = box(300, 400);
    expect(brink({ x: 890, y: 500 }, began, area, one)).toBe(1);
    expect(brink({ x: 890, y: 300 }, began, area, one)).toBeNull();
    expect(brink({ x: 10, y: 300 }, began, area, one)).toBe(-1);
    expect(brink({ x: 10, y: 500 }, began, area, one)).toBeNull();
    expect(brink({ x: 820, y: 500 }, began, area, one)).toBeNull();
    // It began on a page that's out of sight.
    expect(brink({ x: 10, y: 500 }, null, area, one)).toBe(-1);
    // From the left-hand page, anywhere on the right is further on.
    expect(brink({ x: 890, y: 300 }, began, area, two)).toBe(1);
  });

  it("turns for a finger only in the corners", () => {
    const phone = { left: 0, right: 390 };
    const page = { first: box(24, 50), last: box(330, 560), step: 406 };
    expect(corner({ x: 350, y: 610 }, phone, page)).toBe(1);
    expect(corner({ x: 380, y: 480 }, phone, page)).toBe(1);
    expect(corner({ x: 20, y: 20 }, phone, page)).toBe(-1);
    // Only past the end of a line in the middle of the page, or a little under the last one.
    expect(corner({ x: 380, y: 200 }, phone, page)).toBeNull();
    expect(corner({ x: 100, y: 610 }, phone, page)).toBeNull();
    expect(corner({ x: 340, y: 20 }, phone, page)).toBeNull();
  });

  it("takes in the pages that were turned, and nothing else out of sight", () => {
    expect(within(100, 200, null)).toEqual([100, 200]);
    expect(within(100, 200, 40)).toEqual([40, 200]);
    expect(within(100, 200, 260)).toEqual([100, 260]);
    expect(within(100, 200, 150)).toEqual([100, 200]);
  });
});

describe("choosing the last word", () => {
  const text = "“I can’t walk,” said Dr. Mortimer. “Why so?”";
  const word = (of: string) => {
    const { start, end } = wordAt(text, text.indexOf(of));
    return text.slice(start, end);
  };

  it("takes the whole word, and what closes the sentence", () => {
    expect(word("alk")).toBe("walk,”");
    expect(word("ortimer")).toBe("Mortimer.");
    expect(word("so")).toBe("so?”");
    expect(word("said")).toBe("said");
  });

  it("keeps a word with an apostrophe in one piece", () => {
    expect(word("can")).toBe("can’t");
    expect(word("t walk")).toBe("can’t");
  });

  it("knows when a passage goes on to the end of the page", () => {
    expect(reachesEnd("one two.” ", 7, 10)).toBe(true);
    expect(reachesEnd("one two three", 7, 13)).toBe(false);
    expect(reachesEnd("one two three", 13, 7)).toBe(false);
  });
});
