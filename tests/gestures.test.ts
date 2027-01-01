import { expect, it } from "vitest";
import { heading, letGo, pinched, pulled } from "@/lib/gestures";

it("tells a tap from a swipe, and a swipe from a scroll", () => {
  expect(heading(4, 4)).toBeNull();
  expect(heading(-20, 6)).toBe("across");
  expect(heading(10, 30)).toBe("along");
});

it("turns a page that's been pulled far enough, or flicked", () => {
  expect(letGo(-200, 0, 400)).toBe(1);
  expect(letGo(200, 0, 400)).toBe(-1);
  expect(letGo(-40, -0.6, 400)).toBe(1);
  expect(letGo(40, 0.6, 400)).toBe(-1);
});

it("leaves a page that was only peeked past", () => {
  expect(letGo(-60, 0, 400)).toBe(0);
  // Pulled a long way, then pushed back.
  expect(letGo(-300, 0.6, 400)).toBe(0);
  expect(letGo(300, -0.6, 400)).toBe(0);
  expect(letGo(0, 0, 400)).toBe(0);
});

it("only gives a little where there's no page", () => {
  expect(pulled(-100, true)).toBe(-100);
  expect(pulled(-100, false)).toBeCloseTo(-22);
});

it("keeps a pinch to sizes the settings have", () => {
  expect(pinched(20, 1.25)).toBe(25);
  expect(pinched(20, 0.1)).toBe(14);
  expect(pinched(20, 9)).toBe(36);
});
