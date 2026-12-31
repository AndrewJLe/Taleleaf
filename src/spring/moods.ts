/**
 * What Spring does, as poses that change with time. Nothing here draws: the rig pulls every part of him towards these
 * numbers on springs, so that a new mood bends the old movement into the next one and nothing ever jumps.
 */

export type SpringMood =
  | "idle"
  | "hello"
  | "listening"
  | "thinking"
  | "reading"
  | "found"
  | "secret"
  | "sorry"
  | "writing"
  | "pointing"
  | "asleep"
  | "running"
  | "diving";

/** Where each part rests, how stiff its spring is, and how quickly it settles. */
export const PARTS = {
  // The body: where it is, how squashed, and how far it leans.
  x: [0, 120, 16],
  y: [0, 260, 20],
  squash: [1, 230, 15],
  lean: [0, 90, 13],
  // The face: tilted, moved, and where the eyes look.
  tilt: [0, 85, 11],
  faceX: [0, 110, 17],
  faceY: [0, 110, 17],
  lookX: [0, 210, 24],
  lookY: [0, 210, 24],
  eyes: [1, 260, 24],
  eyeLeft: [1, 200, 22],
  eyeRight: [1, 200, 22],
  joy: [0, 190, 24],
  doze: [0, 80, 18],
  brows: [0, 120, 20],
  browLeft: [0, 120, 16],
  browRight: [0, 120, 16],
  mouthWidth: [9, 170, 20],
  mouthCurve: [6, 170, 18],
  mouthOpen: [0, 240, 21],
  mouthX: [0, 130, 18],
  blush: [0.9, 60, 15],
  // The arms, in degrees up from hanging, and how far they stretch. Tucked in, they start from in front of him.
  armLeft: [0, 130, 13],
  armRight: [0, 130, 13],
  reachLeft: [1, 130, 17],
  reachRight: [1, 130, 17],
  tuck: [0, 120, 17],
  // The pages behind him, spread and riffling, and the tip of the leaf.
  fan: [0, 110, 10],
  riffle: [0, 60, 14],
  bend: [0, 60, 9],
  // How far his feet go as he runs.
  stride: [0, 150, 22],
  // What he holds, and what's in the air around him.
  book: [0, 95, 15],
  pad: [0, 95, 15],
  thought: [0, 120, 15],
  sounds: [0, 90, 18],
  snores: [0, 40, 12],
} as const satisfies Record<string, readonly [rest: number, stiffness: number, damping: number]>;

export type Part = keyof typeof PARTS;
export type Pose = Partial<Record<Part, number>>;
export type Point = readonly [x: number, y: number];

/** Parts that never wobble, however bouncy he is. */
export const STEADY: ReadonlySet<Part> = new Set<Part>([
  ...(["eyes", "eyeLeft", "eyeRight", "joy", "doze", "brows", "blush", "sounds", "snores"] as const),
  ...(["lookX", "lookY", "mouthOpen"] as const),
]);

/** Where his arms join, and where they start from when they're tucked in. */
export const SHOULDER: Point = [58, -46];
export const TUCKED: Point = [17, -21];
export const ARM_LENGTH = 47 * 0.9;

/** How quickly he steps, in radians a second. */
export const RUN = 23;

const { sin, PI } = Math;
export const clamp = (v: number, low = 0, high = 1) => Math.max(low, Math.min(high, v));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const ease = (t: number) => {
  const s = clamp(t);
  return s * s * s * (s * (6 * s - 15) + 10);
};
/** Up and back down again between two times. */
export const hump = (t: number, from: number, to: number) =>
  t <= from || t >= to ? 0 : sin(((t - from) / (to - from)) * PI) ** 2;

/** The angle and stretch that put a hand somewhere in front of him. */
function reach(side: 1 | -1, x: number, y: number, tuck = 0): [angle: number, stretch: number] {
  const dx = (x - side * mix(SHOULDER[0], TUCKED[0], tuck)) * side;
  const dy = y - mix(SHOULDER[1], TUCKED[1], tuck);
  const turn = (Math.atan2(dy, dx) * 180) / PI;
  return [74 - (turn < -90 ? turn + 360 : turn), clamp(Math.hypot(dx, dy) / ARM_LENGTH, 0.7, 1.3)];
}

/** The lines he writes on his note pad: where each starts and ends, and how far down it is. */
export const LINES = [
  [-23, 12, -39.5],
  [-23, 15, -30.5],
  [-23, 4, -21.5],
] as const;
export const PAD_SIZE = 0.78;
const LINE_TIME = 1.5;
const PAGE_TIME = 5.4;

/** Where the point of the pencil is, and how much of each line has been written. */
export function pencil(time: number): { x: number; y: number; written: number[] } {
  const t = time % PAGE_TIME;
  const at = Math.min(2, Math.floor(t / LINE_TIME)) as 0 | 1 | 2;
  const along = clamp((t - at * LINE_TIME) / 1.2);
  const line = LINES[at];
  const next = LINES[((at + 1) % 3) as 0 | 1 | 2];
  // Lifted across to the next line, or back up to a clean page.
  const over = ease((t - at * LINE_TIME - 1.2) / (at < 2 ? 0.3 : 1.1));
  return {
    x: PAD_SIZE * mix(mix(line[0], line[1], along), next[0], over),
    y: 1 + PAD_SIZE * mix(line[2], next[2], over) + (along < 1 ? sin(time * 27) * 1.5 : -7 * sin(over * PI)),
    written: LINES.map((_, i) => (at === 2 && over > 0 ? 1 - ease(over * 1.6) : i < at ? 1 : i === at ? along : 0)),
  };
}

/** What each mood looks like, so many seconds in. The glance is where he happens to be looking. */
export const MOODS: Record<SpringMood, (t: number, glance: Point) => Pose> = {
  idle(t, [gx, gy]) {
    const breath = sin(t * 1.9);
    return {
      squash: 1 + breath * 0.017,
      lean: sin(t * 0.8) * 1.4,
      ...{ tilt: gx * 3, faceX: gx * 5, faceY: gy * 3 - breath * 0.8, lookX: gx * 3.2, lookY: gy * 2.6 },
      ...{ armLeft: 3 + breath * 3, armRight: 3 + breath * 3 },
      riffle: hump(t % 6.5, 4.2, 5.6) * 0.8,
      bend: sin(t * 0.8 - 0.7) * 3,
    };
  },
  hello(t) {
    const at = t % 3.6;
    const up = ease(at / 0.35) * (1 - ease((at - 2.35) / 0.5));
    const wave = sin(t * 10) * up;
    return {
      ...{ y: -9 * hump(at, 0.02, 0.4), squash: 1 + sin(t * 3) * 0.013, lean: -4.5 * up + sin(t * 1.5) },
      ...{ tilt: 5 * up + wave * 1.3, faceX: 2, faceY: -2 },
      ...{ mouthWidth: 11, mouthCurve: 7, mouthOpen: 1 + 7 * up },
      ...{ armLeft: 6 + 8 * up, armRight: mix(8, 113, up) + wave * 21, reachRight: 1 + 0.12 * up },
      ...{ fan: 0.35 * up, bend: -5 * up + wave * 2 },
    };
  },
  listening(t) {
    const at = t % 2.7;
    const nod = hump(at, 0.9, 1.4) + hump(at, 1.4, 1.9) * 0.7;
    return {
      ...{ x: 3, squash: 1.022 + sin(t * 2.2) * 0.01 - nod * 0.04, lean: 5 + sin(t * 1.1) * 0.8 },
      ...{ tilt: 6 + nod * 3, faceX: 6, faceY: -3 + nod * 6, lookX: 2.6, lookY: -0.6 + nod, eyes: 1.1 },
      ...{ mouthWidth: 7, mouthCurve: 6 + nod * 2, mouthOpen: 1.4 },
      ...{ armLeft: 4, armRight: 116 + sin(t * 3) * 3, reachRight: 1.08 },
      ...{ sounds: 1, fan: 0.25, bend: 9 },
    };
  },
  thinking(t) {
    const sway = sin(t * 1.25);
    const [angle, stretch] = reach(1, 20 + sway, -39 + sway);
    return {
      ...{ squash: 1 + sin(t * 1.6) * 0.012, lean: -2.5 + sway * 3.2, tilt: -4 + sway * 2.4 },
      ...{ faceX: 4 + sway * 3, faceY: -5, lookX: 3.4 + sway * 1.2, lookY: -4.2, eyeLeft: 0.92, eyeRight: 1.06 },
      ...{ brows: 1, browLeft: -6, browRight: 11, mouthWidth: 5.5, mouthCurve: -1.5, mouthX: -3 },
      ...{ armLeft: 2, armRight: angle + hump(t % 1.5, 0.1, 0.45) * 13, reachRight: stretch },
      ...{ thought: 1, riffle: 1, fan: 0.35, bend: sway * 7 },
    };
  },
  reading(t) {
    const at = t % 3.6;
    const second = at >= 1.5 ? 1.2 : 0;
    const along = at < 3 ? at % 1.5 : 0;
    const jump = (from: number) => ease((along - from) / 0.16);
    // Along each line in three jumps, as eyes go, then across to the next page.
    const x = at < 3 ? -1 + (jump(0.28) + jump(0.62) + jump(0.96)) * 0.667 : mix(1, -1, ease((at - 3.1) / 0.22));
    return {
      ...{ squash: 0.985 + sin(t * 1.8) * 0.011, lean: x * 1.4, tilt: x * 2, faceX: x * 3.5, faceY: -1.5 + second },
      ...{ lookX: x * 3.6, lookY: 3.6 + second / 2, eyes: 0.86, mouthWidth: 6, mouthCurve: 3.6 },
      ...{ armLeft: -46, armRight: -46 + hump(at, 2.95, 3.6) * 30, book: 1 },
      ...{ riffle: hump(at, 3, 3.6) * 0.5, bend: -x * 3 },
    };
  },
  found(t) {
    const at = t % 2.6;
    const hop = (from: number) => {
      const u = (at - from) / 0.52;
      return u > 0 && u < 1 ? 4 * u * (1 - u) : 0;
    };
    const height = hop(0.24) + hop(0.96) * 0.68;
    const dip = hump(at, 0, 0.27) + hump(at, 0.7, 1) * 0.9 + hump(at, 1.42, 1.72) * 0.7;
    const air = Math.min(1, height * 1.6);
    const wiggle = at > 1.72 ? sin((at - 1.72) * 7.6) * clamp((2.6 - at) * 3) : 0;
    return {
      ...{ y: -44 * height, squash: 1 + air * 0.08 - dip * 0.16, lean: wiggle * 5, tilt: wiggle * 4 },
      ...{ faceY: -3 - air * 3, joy: 1, blush: 1, mouthWidth: 12, mouthCurve: 7, mouthOpen: 9 + air * 5 },
      ...{ armLeft: 58 + air * 62 + wiggle * 12, armRight: 58 + air * 62 - wiggle * 12 },
      ...{ reachLeft: 1.06, reachRight: 1.06, fan: 0.5 + air * 1.3, bend: 0 },
    };
  },
  secret(t) {
    // Shakes his head, then keeps still for a moment.
    const shake = sin(t * 4.4) * clamp(1.4 - (t % 3.8));
    const [right, reachRight] = reach(1, -2 + shake * 4, -62 + Math.abs(shake) * 2, 1);
    const [left, reachLeft] = reach(-1, 2 + shake * 4, -61 - Math.abs(shake) * 2, 1);
    return {
      ...{ x: shake * 2, squash: 0.975 + sin(t * 2) * 0.01, lean: shake * 3, tilt: shake * 6 },
      ...{ faceX: shake * 7 + 1, faceY: -2, lookX: sin(t * 1.65) > 0 ? 4 : -4, lookY: -1.4, eyes: 1.08 },
      ...{ brows: 1, browLeft: 9, browRight: 9, mouthWidth: 3, mouthCurve: 1, blush: 1.1 },
      ...{ armLeft: left, armRight: right, reachLeft, reachRight, tuck: 1, bend: shake * 9 },
    };
  },
  sorry(t) {
    const at = t % 4.2;
    const shrug = ease(at / 0.4) * (1 - ease((at - 1.5) / 0.6));
    const sigh = hump(at, 2.2, 3.8);
    return {
      ...{ squash: 0.965 + shrug * 0.03 - sigh * 0.035, lean: 3 * shrug - 2, tilt: -7 * shrug - 3 },
      ...{ faceX: -1, faceY: 5 - shrug * 3 + sigh * 2, lookX: -1.5 + shrug * 2, lookY: 2.6 - shrug * 3, eyes: 0.93 },
      ...{ brows: 1, browLeft: -15, browRight: -15, mouthWidth: 7, mouthCurve: -4.2, blush: 0.7 },
      ...{ armLeft: 52 * shrug, armRight: 52 * shrug, fan: -0.25, bend: 36 - shrug * 9 + sigh * 6 },
    };
  },
  writing(t) {
    const { x, y } = pencil(t);
    const [angle, stretch] = reach(1, x + 12, y - 9);
    const along = (x + 4) / 16;
    return {
      ...{ squash: 0.985 + sin(t * 2) * 0.01, lean: along * 1.6 - 1, tilt: -3 + along * 2 },
      ...{ faceX: -2 + along * 3, faceY: -3, lookX: -1.2 + along * 3, lookY: 4.2, eyes: 0.92 },
      ...{ mouthWidth: 5.5, mouthCurve: 4, mouthX: 1 },
      ...{ armLeft: -52, reachLeft: 0.95, armRight: angle, reachRight: stretch, pad: 1 },
      ...{ riffle: 0.12, bend: -along * 4 },
    };
  },
  pointing(t) {
    const at = t % 2.4;
    const poke = hump(at, 0.5, 0.95) + hump(at, 0.95, 1.4) * 0.8;
    const checks = at > 1.65;
    return {
      ...{ x: poke * 4, squash: 1.01 + sin(t * 2) * 0.01, lean: 3 + poke * 4, tilt: 3 },
      ...{ faceX: 6 + poke * 2, faceY: -2, lookX: checks ? -1 : 4, lookY: checks ? 0 : -0.6 },
      ...{ mouthWidth: 10, mouthCurve: 7, mouthOpen: 4 + poke * 2 },
      ...{ armLeft: 12, armRight: 82 + poke * 5, reachRight: 1.12 + poke * 0.16, fan: 0.4, bend: 8 },
    };
  },
  asleep(t) {
    const breath = sin(t * 1.15);
    return {
      ...{ squash: 0.93 + breath * 0.034, lean: 4.5 + breath * 0.8, tilt: 8 + breath * 1.5 },
      ...{ faceX: 3, faceY: 7 - breath * 2, doze: 1, mouthWidth: 4.5, mouthCurve: 2.4, mouthOpen: 1.4 + breath * 1.4 },
      ...{ armLeft: -3 + breath * 2, armRight: -3 + breath * 2, snores: 1, fan: -0.3 + breath * 0.16 },
      bend: 30 - breath * 6,
    };
  },
  /** To the right. The rig turns him round to run left. */
  running(t) {
    const swing = sin(t * RUN);
    return {
      ...{ lean: 10, tilt: 4, faceX: 13, faceY: -2, lookX: 4, eyes: 1.05 },
      ...{ mouthWidth: 10, mouthCurve: 7, mouthOpen: 6, armLeft: 48 + swing * 70, armRight: 48 - swing * 70 },
      ...{ stride: 1, fan: 0.4, bend: -16 },
    };
  },
  /** Arms up, so that they follow him into the ground and come out of it first. */
  diving: () => ({
    ...{ faceY: -3, eyes: 1.08, mouthWidth: 10, mouthCurve: 7, mouthOpen: 8 },
    ...{ armLeft: 115, armRight: 115, fan: 0.4 },
  }),
};

/** How far down he has to be for none of him to show. */
export const UNDER = 215;
/** A jump, as far below the ground as he is at some time. It's one curve, so it's as quick below the ground as above. */
const jump = (t: number, top: number, high: number, wide: number) => high * (((t - top) / wide) ** 2 - 1);

/** Partway through a dive, from 0 to 1: how far below the ground he is, and how open the hole is that he goes through. */
export function dive(way: "in" | "out", t: number): { depth: number; hole: number } {
  if (way === "in") {
    return {
      depth: t < 0.18 ? 0 : Math.min(UNDER, jump(t, 0.33, 26, 0.15)),
      hole: ease(t / 0.2) * (1 - ease((t - 0.8) / 0.2)),
    };
  }
  // It has closed again by the time he lands.
  return {
    depth: t > 0.72 ? 0 : Math.min(UNDER, jump(t, 0.58, 30, 0.14)),
    hole: ease(t / 0.18) * (1 - ease((t - 0.52) / 0.2)),
  };
}

/** Parts that point the other way when he does. */
export const FACING = ["x", "lean", "tilt", "faceX", "lookX", "mouthX", "bend"] as const satisfies Part[];

/** How lively each mood is. 1 is as it's written above. */
interface Temper {
  speed: number;
  /** How far every movement goes. */
  size: number;
  /** Below 1 he settles without wobbling, and above it he bobs. */
  bounce: number;
  /** How much his pages open and riffle. */
  pages: number;
  /** How floppy the tip is. */
  wobble: number;
  /** How far the tip is held bent. */
  droop: number;
}
const CALM: Temper = { speed: 0.8, size: 0.5, bounce: 1.2, pages: 0.2, wobble: 0.15, droop: 0.15 };
const TEMPERS: Partial<Record<SpringMood, Partial<Temper>>> = {
  hello: { size: 0.95, bounce: 0.7 },
  // Without it he looks neither sad nor sleepy.
  sorry: { droop: 1 },
  asleep: { droop: 1 },
  running: { speed: 1, size: 1, bounce: 1, pages: 0.6, wobble: 0.4, droop: 1 },
  diving: { speed: 1, size: 1, bounce: 1, pages: 0.6, wobble: 0.4 },
};
export const temperOf = (mood: SpringMood): Temper => ({ ...CALM, ...TEMPERS[mood] });

/** The parts that a smaller movement holds nearer to the middle of what they do. */
const MOVING = [
  ...(["x", "squash", "lean", "tilt", "faceX", "faceY", "mouthOpen"] as const),
  ...(["armLeft", "armRight", "bend", "fan"] as const),
];
const middles = new Map<SpringMood, Pose>();
function middleOf(mood: SpringMood): Pose {
  let middle = middles.get(mood);
  if (!middle) {
    middle = {};
    const poses = Array.from({ length: 600 }, (_, i) => MOODS[mood](i * 0.05, [0, 0]));
    for (const part of MOVING) {
      if (poses[0]![part] !== undefined) middle[part] = poses.reduce((sum, p) => sum + p[part]!, 0) / poses.length;
    }
    middles.set(mood, middle);
  }
  return middle;
}

/** The pose for a mood, made as lively as that mood should be. */
export function poseOf(mood: SpringMood, t: number, glance: Point): Pose {
  const { size, bounce } = temperOf(mood);
  const pose = MOODS[mood](t, glance);
  const middle = middleOf(mood);
  for (const part of MOVING) {
    if (middle[part] !== undefined) pose[part] = middle[part] + (pose[part]! - middle[part]) * size;
  }
  // Jumps are measured from the ground, so that a small one never leaves him floating.
  const bob = Math.max(0, bounce - 1);
  pose.y = (pose.y ?? 0) * size - Math.max(0, sin(t * 5.6 - 0.9)) * 9 * bob;
  pose.squash = (pose.squash ?? 1) - sin(t * 5.6) * 0.05 * bob;
  return pose;
}
