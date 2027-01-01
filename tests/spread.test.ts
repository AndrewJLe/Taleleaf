import { expect, it } from "vitest";
import { GAP, spreadOf } from "@/lib/pages";

it("shows one page unless two are asked for", () => {
  expect(spreadOf(1872, 640, 20, false)).toEqual({ across: 1, column: 640, width: 640 });
  expect(spreadOf(342, 640, 20, false)).toEqual({ across: 1, column: 342, width: 342 });
});

it("shows two pages where each has room for a comfortable line", () => {
  expect(spreadOf(1872, 640, 20, true)).toEqual({ across: 2, column: 640, width: 1344 });
  // A laptop's pages are a little narrower, which leaves room beside them.
  const laptop = spreadOf(1392, 640, 20, true);
  expect(laptop).toEqual({ across: 2, column: 560, width: 2 * 560 + GAP });
  expect(spreadOf(903, 640, 20, true).across).toBe(1);
  expect(spreadOf(904, 640, 20, true)).toMatchObject({ across: 2, column: 420 });
});

it("goes by the size of the text", () => {
  expect(spreadOf(1000, 640, 20, true).across).toBe(2);
  expect(spreadOf(1000, 640, 28, true).across).toBe(1);
});

it("never makes them wider than the window or the chosen width", () => {
  for (let room = 300; room < 3000; room += 37) {
    for (const width of [480, 640, 1200]) {
      for (const size of [14, 20, 36]) {
        const spread = spreadOf(room, width, size, true);
        expect(spread.width).toBeLessThanOrEqual(room);
        expect(spread.column).toBeLessThanOrEqual(width);
      }
    }
  }
});
