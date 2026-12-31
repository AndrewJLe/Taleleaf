import type { Guide } from "./guide";
import type { Cast, Told } from "./story";
import { BOX, type Point } from "./web";

/**
 * Everyone in the story as one picture, with a line between any two who are connected. Like someone's own web, it's
 * drawn from what the guide may show at the reader's marker and nothing else, so it can't give anything away.
 *
 * People stand in rows, each set half a step along from the last, so that names never touch and lines have somewhere
 * to go. Who stands where is worked out by swapping people for as long as that makes the lines easier to follow.
 */

/** How many to start with, when there are more than can be taken in at once. */
export const FIRST = { wide: 24, narrow: 12 };

export interface WholeWeb {
  /** Everyone connected to someone in the picture, those the story says most about first. */
  people: Cast[];
  /** Who's connected, by where they are in that list. */
  lines: [number, number][];
  /** Those not connected to anyone yet. */
  alone: Cast[];
  /** How many connected people are left out for now. */
  more: number;
}

export function wholeWeb(guide: Guide, told: Told, most = Infinity): WholeWeb {
  const known = new Set(told.people.map((p) => p.id));
  const ties = guide.ties.filter(({ a, b }) => a !== b && known.has(a) && known.has(b));
  const tied = new Set(ties.flatMap(({ a, b }) => [a, b]));
  const connected = told.people.filter((p) => tied.has(p.id)).sort((a, b) => b.weight - a.weight);
  // Leaving out one or two would hardly make it any clearer.
  const kept = connected.length > most + 2 ? connected.slice(0, most) : connected;
  const at = new Map(kept.map((p, i) => [p.id, i]));
  const lines = new Map<string, [number, number]>();
  for (const { a, b } of ties) {
    const [i, j] = [at.get(a), at.get(b)];
    if (i === undefined || j === undefined) continue;
    const line: [number, number] = i < j ? [i, j] : [j, i];
    lines.set(line.join(), line);
  }
  return {
    people: kept,
    lines: [...lines.values()],
    alone: told.people.filter((p) => !tied.has(p.id)),
    more: connected.length - kept.length,
  };
}

/** The room from one row to the next. */
const ROW = BOX.above + BOX.below + 16;
/** The least and most from one person to the next in a row. */
const STEP = { least: 112, most: 168 };

/** How many fit side by side. Even the narrowest phone has room for three. */
export const columnsIn = (width: number) => Math.max(3, Math.floor(width / STEP.least));

/** A place to stand, in half steps across and rows down. */
interface Spot {
  x: number;
  y: number;
}

/** Work is stopped after this many looks at a line, so that a huge cast can't hold up the page. */
const LOOKS = 3_000_000;
/** How many times to shake things up in search of something better. */
const TRIES = 40;

/** What makes a picture hard to follow, next to a line being one step longer. */
const CROSSED = 1.5;
const THROUGH = 5;

/** Finds everyone a place to stand, where at most so many fit side by side. */
export function arrangeWeb(count: number, lines: [number, number][], columns: number): Spot[] {
  if (count === 0) return [];
  // A few people don't need to be spread across a wide screen.
  const across = Math.min(columns, Math.max(3, Math.ceil(Math.sqrt(count * 1.7))));
  const spots: Spot[] = [];
  // Some places are left empty, which gives lines more ways through.
  for (let y = 0; spots.length < count * 1.2 + 1; y++) {
    for (let x = y % 2; x <= 2 * (across - 1); x += 2) spots.push({ x, y });
  }
  const rows = spots.at(-1)!.y;
  const middle = { x: across - 1, y: rows / 2 };
  const far = (a: Spot, b: Spot) => Math.hypot((a.x - b.x) / 2, a.y - b.y);
  const outward = spots.map((s) => far(s, middle));

  const near = Array.from({ length: count }, () => [] as number[]);
  lines.forEach(([a, b], i) => {
    near[a]!.push(i);
    near[b]!.push(i);
  });
  const other = (line: number, one: number) => (lines[line]![0] === one ? lines[line]![1] : lines[line]![0]);

  /** Which spots a line between two others would run behind. */
  const behind = new Map<number, Set<number>>();
  const between = (s: number, t: number) => {
    const key = s < t ? s * spots.length + t : t * spots.length + s;
    let hit = behind.get(key);
    if (!hit) {
      const [a, b] = [spots[s]!, spots[t]!];
      hit = new Set(spots.flatMap((c, i) => (i !== s && i !== t && runsBehind(a, b, c) ? [i] : [])));
      behind.set(key, hit);
    }
    return hit;
  };

  // Whoever knows most of those already placed goes next, as near to them as there's room.
  const where: number[] = Array(count).fill(-1);
  const who: number[] = Array(spots.length).fill(-1);
  const put = (one: number, spot: number) => {
    where[one] = spot;
    if (spot >= 0) who[spot] = one;
  };
  for (let n = 0; n < count; n++) {
    let next = -1;
    let known = -1;
    for (let i = 0; i < count; i++) {
      if (where[i]! >= 0) continue;
      const met = near[i]!.filter((l) => where[other(l, i)]! >= 0).length * 1000 + near[i]!.length;
      if (met > known) [next, known] = [i, met];
    }
    const friends = near[next]!.map((l) => where[other(l, next)]!).filter((s) => s >= 0);
    let best = -1;
    let lowest = Infinity;
    spots.forEach((s, i) => {
      if (who[i]! >= 0) return;
      const cost = friends.reduce((sum, f) => sum + far(s, spots[f]!), 0) + outward[i]! * 0.1;
      if (cost < lowest) [best, lowest] = [i, cost];
    });
    put(next, best);
  }

  let looks = 0;
  /** How bad everything to do with some of the lines, and whoever stands in two of the spots, is. */
  const costOf = (own: Set<number>, s: number, t: number) => {
    let cost = 0;
    for (const i of own) {
      const [a, b] = [where[lines[i]![0]]!, where[lines[i]![1]]!];
      cost += far(spots[a]!, spots[b]!) ** 1.5;
      for (const c of between(a, b)) if (who[c]! >= 0) cost += THROUGH;
      for (let j = 0; j < lines.length; j++) {
        if (j === i || (own.has(j) && j < i)) continue;
        const [c, d] = [where[lines[j]![0]]!, where[lines[j]![1]]!];
        if (c !== a && c !== b && d !== a && d !== b && cross(spots[a]!, spots[b]!, spots[c]!, spots[d]!)) {
          cost += CROSSED;
        }
      }
    }
    looks += (own.size + 1) * lines.length;
    for (let j = 0; j < lines.length; j++) {
      if (own.has(j)) continue;
      const hit = between(where[lines[j]![0]]!, where[lines[j]![1]]!);
      if (who[s]! >= 0 && hit.has(s)) cost += THROUGH;
      if (who[t]! >= 0 && hit.has(t)) cost += THROUGH;
    }
    // Everyone keeps together, rather than drifting to the edges.
    if (who[s]! >= 0) cost += outward[s]! * 0.1;
    if (who[t]! >= 0) cost += outward[t]! * 0.1;
    return cost;
  };
  const swap = (s: number, t: number) => {
    const [a, b] = [who[s]!, who[t]!];
    who[s] = who[t] = -1;
    if (a >= 0) put(a, t);
    if (b >= 0) put(b, s);
  };
  const settle = () => {
    for (let better = true; better && looks < LOOKS; ) {
      better = false;
      for (let one = 0; one < count && looks < LOOKS; one++) {
        for (let t = 0; t < spots.length; t++) {
          const s = where[one]!;
          if (s === t) continue;
          const own = new Set([...near[one]!, ...(who[t]! >= 0 ? near[who[t]!]! : [])]);
          const before = costOf(own, s, t);
          swap(s, t);
          if (costOf(own, s, t) < before - 1e-9) better = true;
          else swap(s, t);
        }
      }
    }
  };
  /** How bad the whole picture is. */
  const total = () => {
    looks += lines.length ** 2;
    let cost = where.reduce((sum, s) => sum + outward[s]! * 0.1, 0);
    lines.forEach(([a, b], i) => {
      const [s, t] = [where[a]!, where[b]!];
      cost += far(spots[s]!, spots[t]!) ** 1.5;
      for (const c of between(s, t)) if (who[c]! >= 0) cost += THROUGH;
      for (let j = i + 1; j < lines.length; j++) {
        const [c, d] = [where[lines[j]![0]]!, where[lines[j]![1]]!];
        if (c !== s && c !== t && d !== s && d !== t && cross(spots[s]!, spots[t]!, spots[c]!, spots[d]!)) {
          cost += CROSSED;
        }
      }
    });
    return cost;
  };
  settle();
  // Swapping two at a time can get stuck, so a few people are moved at once to see if that leads anywhere better. It's
  // always the same ones, or the picture would change each time it's opened.
  let least = total();
  let seed = 7;
  const pick = (below: number) => {
    seed = (seed * 48271) % 2147483647;
    return seed % below;
  };
  for (let n = 0; n < TRIES && looks < LOOKS; n++) {
    const kept = [...where];
    for (let k = 0; k < 4; k++) swap(where[pick(count)]!, pick(spots.length));
    settle();
    const cost = total();
    if (cost < least - 1e-9) {
      least = cost;
      continue;
    }
    who.fill(-1);
    kept.forEach((spot, one) => put(one, spot));
  }
  const used = where.map((s) => spots[s]!);
  const top = Math.min(...used.map((s) => s.y));
  const left = Math.min(...used.map((s) => s.x));
  return used.map(({ x, y }) => ({ x: x - left, y: y - top }));
}

/** Whether a line would run behind someone's leaf or name, going by the narrowest a step can be. */
function runsBehind(a: Spot, b: Spot, c: Spot): boolean {
  if (c.y < Math.min(a.y, b.y) || c.y > Math.max(a.y, b.y) + 1) return false;
  const on = (s: Spot): Point => ({ x: (s.x * STEP.least) / 2, y: s.y * ROW });
  return meets(on(a), on(b), on(c), BOX.width / 2 - 6);
}

/** How far under the middle of a leaf a name of two lines goes. */
const NAME = 52;

/** Whether a straight line meets the box round a leaf and its name. */
function meets(a: Point, b: Point, c: Point, half: number): boolean {
  let [from, to] = [0, 1];
  for (const [start, by, low, high] of [
    [a.x, b.x - a.x, c.x - half, c.x + half],
    [a.y, b.y - a.y, c.y - BOX.above, c.y + NAME],
  ] as const) {
    if (Math.abs(by) < 1e-9) {
      if (start < low || start > high) return false;
      continue;
    }
    const [one, two] = [(low - start) / by, (high - start) / by];
    from = Math.max(from, Math.min(one, two));
    to = Math.min(to, Math.max(one, two));
  }
  return from < to;
}

function cross(a: Spot, b: Spot, c: Spot, d: Spot): boolean {
  const side = (p: Spot, q: Spot, r: Spot) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
}

export interface WholeLayout {
  /** How wide a name can be. */
  room: number;
  height: number;
  points: Point[];
  /** Each line, drawn round anyone it would otherwise run behind if there's a way. */
  paths: string[];
}

/** Turns places to stand into places in a picture this wide. */
export function drawWeb(spots: Spot[], lines: [number, number][], width: number): WholeLayout {
  const wide = Math.max(0, ...spots.map((s) => s.x)) / 2;
  const down = Math.max(0, ...spots.map((s) => s.y));
  const room = Math.min(BOX.width, Math.floor(width / 3));
  const step = wide > 0 ? Math.min(STEP.most, (width - room) / wide) : 0;
  const left = (width - step * wide) / 2;
  const points = spots.map(({ x, y }) => ({ x: left + (x * step) / 2, y: BOX.above + y * ROW }));
  const paths = lines.map(([i, j]) => {
    const [a, b] = [points[i]!, points[j]!];
    const long = Math.hypot(b.x - a.x, b.y - a.y);
    const aside = { x: (a.y - b.y) / long, y: (b.x - a.x) / long };
    const others = points.filter((_, k) => k !== i && k !== j);
    let best = { hits: Infinity, bend: 0 };
    for (const bend of [0, 30, -30, 60, -60, 90, -90, 130, -130]) {
      const hits = bent(a, b, aside, bend).reduce((sum, p, k, all) => {
        const q = all[k + 1];
        // The curve must stay in the picture, or its end would be cut off.
        if (p.x < 2 || p.x > width - 2 || p.y < 2) return Infinity;
        return q ? sum + others.filter((c) => meets(p, q, c, room / 2 - 6)).length : sum;
      }, 0);
      if (hits < best.hits) best = { hits, bend };
      if (hits === 0) break;
    }
    if (best.bend === 0) return `M${a.x} ${a.y}L${b.x} ${b.y}`;
    const { x, y } = pulled(a, b, aside, best.bend);
    return `M${a.x} ${a.y}Q${x} ${y} ${b.x} ${b.y}`;
  });
  return { room, height: spots.length ? BOX.above + down * ROW + BOX.below : 0, points, paths };
}

/** Where to pull a line towards for its middle to be so far to one side. */
const pulled = (a: Point, b: Point, aside: Point, bend: number): Point => ({
  x: (a.x + b.x) / 2 + aside.x * bend * 2,
  y: (a.y + b.y) / 2 + aside.y * bend * 2,
});

/** Points along a bent line. */
function bent(a: Point, b: Point, aside: Point, bend: number): Point[] {
  if (bend === 0) return [a, b];
  const c = pulled(a, b, aside, bend);
  return Array.from({ length: 13 }, (_, i) => {
    const t = i / 12;
    const [p, q, r] = [(1 - t) ** 2, 2 * t * (1 - t), t * t];
    return { x: p * a.x + q * c.x + r * b.x, y: p * a.y + q * c.y + r * b.y };
  });
}
