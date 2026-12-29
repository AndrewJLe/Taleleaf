import { expect, it } from "vitest";
import { isReading, type Step } from "@/lib/pace";

/** Moves at a steady speed, in characters a second, and says when it first counts as reading. */
function firstRead(speed: number, seconds = 30): number | null {
  const trail: Step[] = [];
  for (let s = 0; s <= seconds; s++) {
    const now = { time: s * 1000, at: 5000 + s * speed };
    trail.push(now);
    if (isReading(trail, now)) return s;
  }
  return null;
}

it("tells reading from scrolling by how long a page takes", () => {
  expect(firstRead(0)).toBe(8);
  // About 250 words a minute, then about 1,000.
  expect(firstRead(25)).toBe(8);
  expect(firstRead(100)).toBe(8);
  // A page every three seconds.
  expect(firstRead(330)).toBeNull();
});

it("counts someone who scrolls a long way and then stops to read", () => {
  const trail = [0, 1, 2, 3].map((s) => ({ time: s * 1000, at: s * 4000 }));
  expect(isReading(trail, { time: 9000, at: 12_000 })).toBe(false);
  expect(isReading(trail, { time: 11_000, at: 12_000 })).toBe(true);
});
