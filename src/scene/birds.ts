import { clamp, lerp, smooth } from "./maths";

/** Where birds over the lake are above, in the drawing's units. */
const LAKE_LINE = 700;

/** One bird in a flock, and where it is in its own rhythm of flapping and gliding. */
interface Member {
  dx: number;
  dy: number;
  size: number;
  beat: number;
  rate: number;
  cycle: number;
  shift: number;
}
export type Flock = Member[];

export interface Bird {
  x: number;
  y: number;
  size: number;
  tilt: number;
  /** Where its wings are, and how hard they're flapping. */
  beat: number;
  power: number;
  /** How high it is above the water, and where that water is. */
  height: number;
  water: number;
}

const LOW = [
  [0, 0, 1.28],
  [-58, -16, 1.12],
  [-104, 9, 1.2],
] as const;
const HIGH = [
  [0, 0, 0.92],
  [-44, 13, 0.82],
  [-74, -9, 0.86],
  [-122, 6, 0.76],
  [-150, 22, 0.8],
] as const;

export function makeFlock(low: boolean): Flock {
  return (low ? LOW : HIGH).map(([dx, dy, size], i) => ({
    dx,
    dy,
    size,
    beat: i * 2.1,
    rate: 13.5 + ((i * 1.7) % 2.4),
    cycle: 3.6 + ((i * 1.3) % 1.9),
    shift: i * 1.37,
  }));
}

/** Moves a flock on by `dt` seconds. Low birds come down over the lake, skim it and climb away. */
export function flyFlock(flock: Flock, low: boolean, time: number, dt: number): Bird[] {
  const height = (along: number) =>
    low ? lerp(96, 17, Math.sin(Math.PI * clamp(along)) ** 1.5) : 108 - 30 * along + Math.sin(along * 7) * 7;

  return flock.map((bird) => {
    // Flap for about half of each cycle, easing in and out of it.
    const c = ((time + bird.shift) % bird.cycle) / bird.cycle;
    const power = smooth(c / 0.12) * (1 - smooth((c - 0.5) / 0.16));
    bird.beat += dt * bird.rate * lerp(0.35, 1, power);

    const x = -60 + time * (low ? 92 : 78) + bird.dx + Math.sin(time * 0.6 + bird.shift * 2) * 9;
    const along = (x + 60) / 1560;
    const bob = Math.sin(time * 1.1 + bird.shift * 3) * 3 - power * 3;
    const h = height(along) + (low ? -bird.dy * 0.7 : bird.dy) + bob;
    const slope = (height(along + 0.01) - height(along - 0.01)) / 31;
    const water = LAKE_LINE + bird.dy * 0.3;
    return {
      x,
      y: low ? water - h : h,
      size: bird.size,
      tilt: (low ? -slope : slope) * 0.9 - power * 0.05,
      beat: bird.beat,
      power,
      height: h,
      water,
    };
  });
}

/**
 * Draws a bird from the side, flying right. Each wing is an arm and a hand with a joint between,
 * worked out in depth and then seen from a little above.
 */
export function drawBird(ctx: CanvasRenderingContext2D, bird: Bird, near: string, far: string) {
  const { x, y, size, tilt, beat, power } = bird;
  const down = Math.max(0, -Math.cos(beat));
  const arm = lerp(0.2, 0.2 + Math.sin(beat) * 0.72, power);
  // The hand trails the arm, and folds in on the way up.
  const hand = lerp(0.04, 0.1 + Math.sin(beat - 0.95) * 0.98, power);
  const fold = lerp(0.12, 0.62 * (1 - down), power);

  const wing = (side: 1 | -1) => {
    const back: [number, number][] = [];
    ctx.beginPath();
    for (let i = 0; i <= 12; i++) {
      const s = i / 12;
      const onArm = Math.min(s, 0.42) * 23;
      const onHand = Math.max(0, s - 0.42) * 23 * (1 - fold * 0.3);
      const up = onArm * Math.sin(arm) + onHand * Math.sin(hand);
      const out = onArm * Math.cos(arm) + onHand * Math.cos(hand);
      const h = Math.max(0, (s - 0.42) / 0.58);
      const front =
        4.1 +
        1.1 * Math.sin((Math.PI * Math.min(s, 0.42)) / 0.84) -
        h ** 1.55 * (7.4 + fold * 4) +
        down * power * s * 2;
      const chord = lerp(6.9, 5.7, Math.min(1, s / 0.42)) * (1 - h ** 2.1);
      const at = -0.7 - up + side * out * 0.36;
      ctx.lineTo(front, at);
      back.push([front - chord, at + 0.25]);
    }
    for (const [px, py] of back.reverse()) ctx.lineTo(px, py);
    ctx.closePath();
    ctx.fill();
  };

  ctx.save();
  ctx.translate(x, y - lerp(0, Math.sin(beat + 2.4) * 1.1, power) * size);
  ctx.rotate(tilt);
  ctx.scale(size, size);
  ctx.fillStyle = far;
  wing(-1);
  ctx.fillStyle = near;
  ctx.beginPath();
  ctx.moveTo(13, 0.1);
  ctx.quadraticCurveTo(11.4, -0.5, 10.7, -1.1);
  ctx.quadraticCurveTo(9.2, -2.2, 7.2, -1.5);
  ctx.quadraticCurveTo(1.5, -2.5, -5.5, -0.7);
  ctx.quadraticCurveTo(-9, -0.4, -12.4, -1);
  ctx.quadraticCurveTo(-11.6, 0.1, -12, 1.1);
  ctx.quadraticCurveTo(-8.6, 0.7, -5.5, 0.9);
  ctx.quadraticCurveTo(1.5, 2.9, 7.6, 1);
  ctx.quadraticCurveTo(9.6, 1, 10.9, 0.4);
  ctx.closePath();
  ctx.fill();
  wing(1);
  ctx.restore();
}
