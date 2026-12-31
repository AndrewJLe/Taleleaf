import type { Guide } from "./guide";
import { type Cast, type Link, linksOf, type Told } from "./story";

/**
 * Someone's connections as a picture: them in the middle, those they're connected to in a ring, and lines between
 * any of those who are connected to each other. It's drawn from what the guide may show at the reader's marker and
 * nothing else, so it can't give anything away.
 */

/** Any more than this and the lines can't be followed. */
const ROOM = 10;

export interface Web {
  /** Those in the ring, in the order they go round it. */
  ring: { person: Cast; link: Link }[];
  /** Which of them are connected to each other, by where they are in the ring. */
  across: [number, number][];
  /** How many are left out for want of room. */
  more: number;
}

export function webOf(guide: Guide, told: Told, id: string): Web {
  const all = linksOf(guide, id).flatMap((link) => {
    const person = told.people.find((p) => p.id === link.id);
    return person ? [{ person, link }] : [];
  });
  // Those the story says most about are kept.
  const kept = new Set([...all].sort((a, b) => b.person.weight - a.person.weight).slice(0, ROOM));
  const people = all.filter((one) => kept.has(one));
  const tied = new Set(guide.ties.map(({ a, b }) => pair(a, b)));
  const ring = untangle(people, (one, two) => tied.has(pair(one.person.id, two.person.id)));
  const across = ring.flatMap((one, i) =>
    ring.flatMap((two, j): [number, number][] =>
      j > i && tied.has(pair(one.person.id, two.person.id)) ? [[i, j]] : [],
    ),
  );
  return { ring, across, more: all.length - people.length };
}

const pair = (a: string, b: string) => [a, b].sort().join();

/** Puts those who are connected near each other, by moving or swapping people for as long as that helps. */
function untangle<T>(items: T[], tied: (a: T, b: T) => boolean): T[] {
  const lengthOf = (ring: T[]) => {
    let sum = 0;
    ring.forEach((a, i) => {
      for (let j = i + 1; j < ring.length; j++) if (tied(a, ring[j]!)) sum += Math.min(j - i, ring.length - j + i);
    });
    return sum;
  };
  let best = items;
  let least = lengthOf(items);
  for (let better = true; better; ) {
    better = false;
    for (let i = 0; i < items.length; i++) {
      for (let j = 0; j < items.length; j++) {
        const moved = best.toSpliced(i, 1).toSpliced(j, 0, best[i]!);
        const swapped = best.with(i, best[j]!).with(j, best[i]!);
        for (const ring of [moved, swapped]) {
          const length = lengthOf(ring);
          if (length >= least) continue;
          [best, least, better] = [ring, length, true];
        }
      }
    }
  }
  return best;
}

export interface Point {
  x: number;
  y: number;
}

/** The room each person takes, in pixels: a leaf with a name of up to three lines under it. */
export const BOX = { width: 98, above: 26, below: 80 };

export interface Layout {
  /** How wide a name can be. On a narrow phone that's less, so that three fit side by side. */
  room: number;
  height: number;
  middle: Point;
  points: Point[];
}

/** Where the leaves go in a picture this wide. It's only as tall as it has to be for no two to touch. */
export function layOut(count: number, width: number): Layout {
  const room = Math.min(BOX.width, Math.floor(width / 3));
  const across = Math.min(width - room, 460) / 2;
  let down = count > 2 ? BOX.above + BOX.below : 0;
  for (; ; down += 10) {
    const middle = { x: width / 2, y: BOX.above + down };
    const points = around(count, across, down).map(({ x, y }) => ({ x: middle.x + x, y: middle.y + y }));
    const all = [middle, ...points];
    const clear = all.every((a, i) => all.slice(i + 1).every((b) => apart(a, b, room)));
    if (clear || down > 2000) return { room, height: 2 * down + BOX.above + BOX.below, middle, points };
  }
}

const apart = (a: Point, b: Point, room: number) =>
  Math.abs(a.x - b.x) >= room || Math.abs(a.y - b.y) >= BOX.above + BOX.below;

const STEPS = 720;

/** Points evenly spaced along an oval with its sides pressed flat, which keeps them clear of the middle, starting from the top. Two go on either side instead. */
function around(count: number, across: number, down: number): Point[] {
  const at = (step: number) => {
    const turn = (step / STEPS) * 2 * Math.PI - (count > 2 ? Math.PI / 2 : Math.PI);
    return { x: across * Math.max(-1, Math.min(1, 1.25 * Math.cos(turn))), y: down * Math.sin(turn) };
  };
  const lengths = [0];
  for (let i = 1; i <= STEPS; i++) {
    const [a, b] = [at(i - 1), at(i)];
    lengths.push(lengths[i - 1]! + Math.hypot(b.x - a.x, b.y - a.y));
  }
  return Array.from({ length: count }, (_, i) =>
    at(lengths.findIndex((l) => l >= (lengths[STEPS]! * i) / count - 1e-6)),
  );
}

/**
 * A line between two in the ring. Those next to each other get a straight one. Any other bends to pass between the
 * ring and the middle, or it would seem to lead to whoever it ran behind.
 */
export function lineAcross({ middle, points }: Layout, from: number, to: number): string {
  const [a, b] = [points[from]!, points[to]!];
  const gap = Math.abs(from - to);
  if (gap === 1 || gap === points.length - 1) return `M${a.x} ${a.y}L${b.x} ${b.y}`;
  const across = Math.max(...points.map((p) => Math.abs(p.x - middle.x)));
  const down = Math.max(...points.map((p) => Math.abs(p.y - middle.y)));
  let x = ((a.x + b.x) / 2 - middle.x) / across;
  let y = ((a.y + b.y) / 2 - middle.y) / down;
  // Straight across from each other, either way round would do.
  if (Math.hypot(x, y) < 0.05) [x, y] = [(b.y - a.y) / down, (a.x - b.x) / across];
  const pull = 0.55 / Math.hypot(x, y);
  const through = { x: middle.x + x * pull * across, y: middle.y + y * pull * down };
  // The bend that takes the line's own middle through that point.
  const bend = { x: 2 * through.x - (a.x + b.x) / 2, y: 2 * through.y - (a.y + b.y) / 2 };
  return `M${a.x} ${a.y}Q${bend.x} ${bend.y} ${b.x} ${b.y}`;
}
