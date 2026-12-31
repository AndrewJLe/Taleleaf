// @vitest-environment node
import { describe, expect, it } from "vitest";
import type { View } from "@/lib/marker";
import {
  arrive,
  isAhead,
  jumpTo,
  lingerOn,
  readElsewhere,
  readFrom,
  type Reading,
  scrollTo,
  settle,
  startReading,
  stepBack,
  stepTo,
  turnTo,
} from "@/lib/reading";
import type { Place } from "@/lib/types";

/** Two chapters of ten pages, each 1000 characters. */
const lengths = [10_000, 10_000];
const at = (page: number): Place => ({ chapter: Math.floor(page / 10), offset: (page % 10) * 1000 });
const page = (n: number): View => ({ from: at(n), to: { ...at(n), offset: at(n).offset + 1000 } });
const end = (n: number) => page(n).to;

/** Someone with the book open at a page, who has read up to the end of it. */
const reader = (n: number) => startReading(at(n), end(n));
/** Stays on the page long enough to read it. */
const stay = (r: Reading, n: number) => settle(r, page(n), page(n), lengths);
const turn = (r: Reading, from: number, to: number) => turnTo(r, at(to), page(from), lengths);
/** Turns pages one after another without stopping. */
const flick = (r: Reading, from: number, to: number) => {
  const by = Math.sign(to - from);
  for (let n = from; n !== to; n += by) r = arrive(turn(r, n, n + by), page(n + by), lengths);
  return r;
};

describe("what counts as read", () => {
  it("counts a page once it's been open for a moment, and keeps the place", () => {
    let r = turn(reader(0), 0, 1);
    expect(r.marker).toEqual(end(0));
    r = stay(r, 1);
    expect(r.saved).toEqual({ place: at(1), marker: end(1) });
    expect(isAhead(r, lengths)).toBe(false);
  });

  it("doesn't count pages that are flicked past, and remembers where they started", () => {
    const r = stay(flick(reader(0), 0, 12), 12);
    expect(r.marker).toEqual(end(0));
    expect(isAhead(r, lengths)).toBe(true);
    expect(r.returnTo).toEqual(at(1));
    expect(r.saved).toEqual({ place: at(1), marker: end(0) });
  });

  it("forgives turning past one page, even into the next chapter", () => {
    expect(stay(flick(reader(3), 3, 5), 5).saved).toEqual({ place: at(5), marker: end(5) });
    expect(stay(flick(reader(8), 8, 10), 10).marker).toEqual(end(10));
    expect(stay(flick(reader(3), 3, 6), 6).marker).toEqual(end(3));
  });

  it("goes by the page that's there at the end, not the one it started with", () => {
    // The moment for page 1 is up while page 2 is showing.
    const r = flick(reader(0), 0, 2);
    expect(settle(r, page(1), page(2), lengths)).toBe(r);
    expect(settle(r, page(1), null, lengths)).toBe(r);
  });

  it("never moves the marker back", () => {
    const back = stay(flick(reader(5), 5, 2), 2);
    expect(back.marker).toEqual(end(5));
    expect(back.returnTo).toBeNull();
    expect(back.saved.place).toEqual(at(2));
  });

  it("asks for less time on a short page, and never more than two seconds", () => {
    expect(lingerOn({ from: at(0), to: { chapter: 0, offset: 40 } }, lengths)).toBe(80);
    expect(lingerOn(page(0), lengths)).toBe(2000);
    expect(lingerOn({ from: at(9), to: end(12) }, lengths)).toBe(2000);
    // A page with only a picture on it.
    expect(lingerOn({ from: at(4), to: at(4) }, lengths)).toBe(0);
  });
});

describe("finding the way back", () => {
  it("ends once the pages are turned back to where they were", () => {
    const r = flick(flick(reader(0), 0, 6), 6, 1);
    expect(r).toMatchObject({ place: at(1), returnTo: null, trail: [] });
    expect(stay(r, 1).marker).toEqual(end(1));
  });

  it("takes the reader's word for how far they've read", () => {
    const r = flick(reader(0), 0, 6);
    expect(readFrom(r, r.place, end(6))).toMatchObject({
      returnTo: null,
      saved: { place: at(6), marker: end(6) },
    });
  });

  it("keeps the place while looking elsewhere, however far that goes", () => {
    let r = jumpTo(reader(2), at(9), { place: at(2) });
    r = stay(flick(r, 9, 14), 14);
    expect(r).toMatchObject({ returnTo: at(2), marker: end(2), saved: { place: at(2), marker: end(2) } });
    r = jumpTo(r, at(17), { place: at(14) });
    r = stepBack(r);
    expect(r).toMatchObject({ place: at(14), returnTo: at(2) });
    expect(stepBack(r)).toMatchObject({ place: at(2), returnTo: null, trail: [], marker: end(2) });
  });

  it("goes back to the last page read after jumping from one that was only being turned past", () => {
    const r = jumpTo(flick(reader(0), 0, 2), at(15), { place: at(2) });
    expect(r.returnTo).toEqual(at(1));
  });

  it("lets a new chapter be started from the menu, and taken back", () => {
    const r = stepTo(reader(9), at(10), { place: at(9) }, lengths);
    expect(r).toMatchObject({ place: at(10), returnTo: null, saved: { place: at(10) } });
    expect(stepBack(r)).toMatchObject({ place: at(9), saved: { place: at(9) } });
  });

  it("offers the page reached on another device, until reading goes on here", () => {
    const far = { place: at(7), marker: end(7) };
    const r = readElsewhere(reader(1), far, false);
    expect(r).toMatchObject({ place: at(1), returnTo: at(7), elsewhere: true, saved: far });
    expect(turn(r, 1, 2)).toMatchObject({ returnTo: null, saved: { place: at(2), marker: end(7) } });
    expect(readElsewhere(reader(7), far, true).returnTo).toBeNull();
  });
});

describe("one long scroll", () => {
  /** What's on screen a number of characters down. */
  const screen = (from: number): View => ({
    from: { chapter: 0, offset: from },
    to: { chapter: 0, offset: from + 1000 },
  });
  const scroll = (r: Reading, from: number, still = true) =>
    scrollTo(r, screen(from), { still, moved: true }, { place: r.place }, lengths);

  it("counts what has stayed on screen while scrolling slowly", () => {
    let r = scroll(reader(0), 300, false);
    r = scroll(r, 600, false);
    // The words at the end of the first of those are still showing.
    r = settle(r, screen(300), screen(600), lengths);
    expect(r.marker).toEqual({ chapter: 0, offset: 1300 });
    expect(isAhead(r, lengths)).toBe(false);
  });

  it("doesn't count what rushes past, and says so", () => {
    let r = reader(0);
    for (let from = 900; from <= 4500; from += 900) r = scroll(r, from);
    r = settle(r, screen(4500), screen(4500), lengths);
    expect(r.marker).toEqual(end(0));
    expect(r.returnTo).toEqual({ chapter: 0, offset: 900 });
    // Back at the start of what isn't read, it's as if nothing happened.
    r = scroll(r, 800);
    expect(r.returnTo).toBeNull();
    expect(settle(r, screen(800), screen(800), lengths).marker).toEqual({ chapter: 0, offset: 1800 });
  });

  it("stays put when only the text changed shape", () => {
    const r = reader(0);
    expect(scrollTo(r, screen(20), { still: true, moved: false }, { place: r.place }, lengths)).toBe(r);
  });
});
