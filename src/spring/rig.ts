import {
  ARM_LENGTH,
  clamp,
  dive,
  ease,
  FACING,
  LINES,
  mix,
  MOODS,
  PAD_SIZE,
  type Part,
  PARTS,
  pencil,
  type Point,
  poseOf,
  RUN,
  SHOULDER,
  type SpringMood,
  STEADY,
  temperOf,
  TUCKED,
} from "./moods";

/**
 * Spring, drawn as shapes that are moved for every frame the screen can show. He stands on y = 0, and is about 175
 * tall and 130 wide.
 */

const LIGHT = "#8fd094";
const GREEN = "#62b678";
const DEEP = "#3a8f63";
const INK = "#17352a";
const CORAL = "#e2725b";
const CREAM = "#fff8e6";
const EDGE = "#d8c9a4";

const OUTLINE = { stroke: INK, "stroke-width": 1.8, "stroke-linejoin": "round" };
const ROUND = { "stroke-linecap": "round", "stroke-linejoin": "round", fill: "none" };

/** How far his body is off the ground, and where his face and feet are. */
const LIFT = 4;
const FACE = -68;
const EYE = { x: 28.35, width: 10.3, height: 13.4 };
const FOOT = 26.25;
const LEG = 15;

/** The cover and pages behind him: how far each is turned and moved, its color, and which turn together. */
const PAGES = [
  { turn: 8.1, shift: 4.5, color: DEEP, group: 0 },
  { turn: 5.94, shift: 3.24, color: CREAM, group: 1 },
  { turn: 4.5, shift: 2.52, color: EDGE, group: 2 },
  { turn: 3.96, shift: 2.16, color: CREAM, group: 2 },
  { turn: 2.61, shift: 1.44, color: EDGE, group: 3 },
  { turn: 2.07, shift: 1.08, color: CREAM, group: 3 },
] as const;

const { sin, cos, abs, max, min, PI, sqrt, exp } = Math;
const f = (n: number) => Math.round(n * 1000) / 1000;
/** Free up to one point, then slower and slower, and never past another. */
const soft = (v: number, free: number, most: number) =>
  v <= free ? v : free + (most - free) * (1 - exp(-(v - free) / (most - free)));

/** The teardrop, with its tip bent to one side. */
function drop(bend: number): string {
  const x = f(20 + bend * 1.35);
  const y = f(-174 + bend * bend * 0.0125);
  return `M0-9C-45-9-67-37-65-69C-63-112 ${f(-20 + bend * 0.42)} ${f(-117 - bend * 0.12)} ${x} ${y}C${f(26 + bend * 0.45)} ${f(-136 + abs(bend) * 0.05)} 66-112 65-69C64-37 45-9 0-9Z`;
}

type Attributes = Record<string, string | number>;
function add<K extends keyof SVGElementTagNameMap>(to: SVGElement, tag: K, attributes: Attributes = {}) {
  const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
  set(el, attributes);
  to.appendChild(el);
  return el;
}
function set(el: SVGElement, attributes: Attributes) {
  for (const [name, value] of Object.entries(attributes)) el.setAttribute(name, String(value));
}
const move = (el: SVGElement, transform: string) => el.setAttribute("transform", transform);
const show = (el: SVGElement, opacity: number) => el.setAttribute("opacity", String(f(opacity)));

interface Pull {
  x: number;
  v: number;
}
function pull(spring: Pull, to: number, stiffness: number, damping: number, dt: number) {
  spring.v += (stiffness * (to - spring.x) - damping * spring.v) * dt;
  spring.x += spring.v * dt;
}

const SIDES = [-1, 1] as const;
let made = 0;

/** Draws every part once. Only their shapes and places change after that. */
function build(svg: SVGSVGElement) {
  svg.replaceChildren();
  const id = `spring-${++made}`;
  const defs = add(svg, "defs");
  const fade = add(defs, "linearGradient", {
    ...{ id: `${id}-fade`, gradientUnits: "userSpaceOnUse", x1: 20, y1: -174, x2: 0, y2: -8 },
  });
  add(fade, "stop", { offset: 0.05, "stop-color": LIGHT });
  add(fade, "stop", { offset: 0.72, "stop-color": GREEN });
  const inMouth = add(add(defs, "clipPath", { id: `${id}-mouth` }), "path");

  const stage = add(svg, "g", { transform: "translate(130 236)" });
  // The hole he dives through. He's cut off along the near side of it.
  const hole = add(stage, "ellipse", { rx: 0, ry: 0, fill: "#1a2b24", opacity: 0 });
  const ground = add(add(defs, "clipPath", { id: `${id}-ground` }), "path");
  const cut = add(stage, "g");
  const all = add(cut, "g");
  const shadow = add(all, "ellipse", { rx: 62, ry: 7, fill: "#1a2b24" });
  const confetti = Array.from({ length: 12 }, (_, i) =>
    add(all, "path", {
      ...{ d: "M0 0C2-6 9-7 15 0C9 5 2 6 0 0Z", opacity: 0 },
      fill: [GREEN, "#f3a95c", LIGHT, "#ffd75e", CORAL, DEEP][i % 6]!,
    }),
  );
  const legs = SIDES.map(() => [
    add(all, "path", { ...ROUND, stroke: INK, "stroke-width": LEG }),
    add(all, "path", { ...ROUND, stroke: DEEP, "stroke-width": LEG - 4 }),
  ]);
  const feet = SIDES.map((side) => {
    const foot = add(all, "g");
    add(foot, "ellipse", { cx: side * 2.5, cy: -7.5, rx: 20, ry: 10.6, fill: DEEP, ...OUTLINE });
    return foot;
  });

  const root = add(all, "g");
  const pages = PAGES.map(({ color, group }) => {
    const page = add(root, "g");
    const cover = group === 0 ? { ...OUTLINE, "stroke-width": 4, "paint-order": "stroke" } : {};
    return { page, shape: add(page, "path", { fill: color, ...cover }) };
  });
  const body = add(root, "path", { fill: `url(#${id}-fade)`, ...OUTLINE, "stroke-width": 2 });

  const face = add(root, "g");
  const cheeks = SIDES.map((side) =>
    add(face, "ellipse", { cx: side * (EYE.x + 15), cy: FACE + 17, rx: 9, ry: 5.8, fill: "#ff9f93" }),
  );
  const eyes = SIDES.map((side) => {
    const eye = add(face, "g");
    return {
      ...{ side, eye },
      ball: add(eye, "path", { fill: INK, ...OUTLINE, "stroke-width": 3.6 }),
      shine: add(eye, "circle", { r: 4.6, fill: "#fff" }),
      glint: add(eye, "circle", { r: 2.1, fill: "#fff" }),
    };
  });
  const brows = SIDES.map(() =>
    add(face, "path", { ...ROUND, d: "M-8 1.5Q0-3.5 8 1.5", stroke: INK, "stroke-width": 4 }),
  );
  const mouth = add(face, "path", { ...ROUND, stroke: INK, "stroke-width": 4.4, fill: "#5e2030" });
  const tongue = add(add(face, "g", { "clip-path": `url(#${id}-mouth)` }), "ellipse", {
    rx: 7,
    ry: 5,
    fill: "#ff8f96",
  });

  const book = add(root, "g");
  add(book, "path", {
    d: "M0-39C-16-50-34-53-51-50V-12C-34-15-16-12 0-2C16-12 34-15 51-12V-50C34-53 16-50 0-39Z",
    ...{ fill: "#fbf5e6", ...OUTLINE },
  });
  const turning = add(book, "path", { ...OUTLINE, fill: "#fffaf0", stroke: EDGE, "stroke-width": 1.5 });
  add(book, "path", {
    d: "M0-33C-17-44-37-47-56-43V-6C-37-10-17-7 0 4C17-7 37-10 56-6V-43C37-47 17-44 0-33Z",
    ...{ fill: CORAL, ...OUTLINE },
  });
  add(book, "path", { d: "M0-33V4", stroke: "#000", "stroke-opacity": 0.18, "stroke-width": 3 });
  add(book, "path", { d: "M20-17C22-29 32-34 43-33C43-22 34-14 20-17Z", fill: "#fff", opacity: 0.6 });

  const pad = add(root, "g");
  add(pad, "rect", { x: -32, y: -52, width: 58, height: 45, rx: 5, fill: "#fffaf0", ...OUTLINE });
  add(pad, "path", { d: "M-32-46a6 6 0 0 1 6-6H20a6 6 0 0 1 6 6V-45H-32Z", fill: CORAL });
  const ink = LINES.map(([from, to, y]) => {
    const wave = (to - from) / 6;
    const waves = `q${f(wave / 4)} -3.2 ${f(wave / 2)} 0t${f(wave / 2)} 0`.repeat(6);
    return add(pad, "path", {
      ...{ ...ROUND, d: `M${from} ${y}${waves}`, stroke: "#6d9c83", "stroke-width": 2.4 },
      ...{ pathLength: 1, "stroke-dasharray": "1 2" },
    });
  });

  const armLeft = add(root, "path", { fill: DEEP, ...OUTLINE });
  const pen = add(root, "g");
  add(pen, "path", { d: "M0 0L3-9L27-27L32-21L9-3Z", fill: "#ffc857", ...OUTLINE });
  add(pen, "path", { d: "M0 0L3-9L9-3Z", fill: "#f6e2bd", ...OUTLINE });
  add(pen, "path", { d: "M27-27L32-21L36-24.5L31-30.5Z", fill: CORAL, ...OUTLINE });
  const armRight = add(root, "path", { fill: DEEP, ...OUTLINE });

  const thought = add(all, "g");
  const puff = { fill: "#fff", stroke: "#bfd0c6", "stroke-width": 2 };
  add(thought, "circle", { r: 4.5, ...puff });
  add(thought, "circle", { r: 7, cx: 10, cy: -13, ...puff });
  const cloud = add(thought, "g");
  add(cloud, "rect", { x: -28, y: -17, width: 56, height: 34, rx: 17, ...puff });
  const dots = [-13, 0, 13].map((cx) => add(cloud, "circle", { cx, r: 4.2, fill: DEEP }));
  const sounds = [0, 1, 2].map((i) => {
    const [x, y, curve] = [10 + i * 11, 9 + i * 6, 17 + i * 13];
    const d = `M${x} ${-y}C${curve} ${-3 - i} ${curve} ${3 + i} ${x} ${y}`;
    return add(all, "path", { ...ROUND, d, stroke: DEEP, "stroke-width": 4 });
  });
  const snores = [0, 1, 2].map(() =>
    add(all, "path", { ...ROUND, d: "M-6-7H6L-6 7H6", stroke: "#5f8a77", "stroke-width": 3.8 }),
  );
  return {
    ...{ id, hole, ground, cut, all, shadow, confetti, legs, feet, root, pages, body, face, cheeks, eyes, brows, mouth, inMouth, tongue },
    ...{ book, turning, pad, ink, pen, arms: [armLeft, armRight], thought, cloud, dots, sounds, snores },
  };
}

export interface Rig {
  /** Moves everything on by some seconds. */
  step: (seconds: number) => void;
  setMood: (mood: SpringMood) => void;
  /** Turns his eyes, from -1 to 1 each way, or lets him look about by himself. */
  look: (at: Point | null) => void;
  /** A small nod, as a word is written. */
  nod: () => void;
  /** Makes him jump and laugh. */
  poke: () => void;
  /** Sets him running, to the right or the left, until he's given a mood. */
  run: (way: 1 | -1) => void;
  /** Sets him diving into the ground, or up out of it, until he's given a mood. */
  dive: (way: "in" | "out") => void;
  /** How far through the dive he is, from 0 to 1. */
  diveTo: (part: number) => void;
  /** Turns the page of the book he's reading. */
  turnPage: () => void;
  /** How quickly he goes about things. 1 is as usual. */
  setPace: (pace: number) => void;
}

export function rigUp(svg: SVGSVGElement, first: SpringMood): Rig {
  const parts = build(svg);
  const springs = Object.fromEntries(
    Object.entries(PARTS).map(([part, [rest]]) => [part, { x: rest, v: 0 }]),
  ) as Record<Part, Pull>;
  // These follow the others: the tip and pages trail behind him, and his feet leave the ground after he does.
  const [tip, tipBehind, swing, ground] = [0, 0, 0, 0].map((): Pull => ({ x: 0, v: 0 })) as [Pull, Pull, Pull, Pull];
  let mood = first;
  let temper = temperOf(first);
  /** Seconds altogether, for what carries on through a change of mood, and in this mood at its own speed. */
  let clock = 0;
  let time = 0;
  let blink = { since: 9, next: 1.6 };
  let laughing = 0;
  let looking: Point | null = null;
  let glance: Point = [0, 0];
  let nextGlance = 0;
  let lastY = 0;
  /** How far down his note pad he's got. He carries on from there, however often he stops. */
  let written = 0;
  let pace = 1;
  /** Which way he's running. */
  let way: 1 | -1 = 1;
  let diving: "in" | "out" | null = null;
  let dived = 0;

  function glanceNow(): Point {
    if (time > nextGlance) {
      nextGlance = time + 1.4 + Math.random() * 2.4;
      glance = Math.random() < 0.45 ? [0, 0] : [Math.random() * 2 - 1, Math.random() * 1.2 - 0.6];
    }
    return looking ?? glance;
  }

  function step(seconds: number) {
    // Browsers can give two frames the same time, and nothing can be worked out from no time at all.
    if (!(seconds > 0)) return;
    clock += seconds;
    time += seconds * temper.speed * pace;
    const pose = poseOf(mood, time, glanceNow());
    if (mood === "running" && way < 0) {
      for (const part of FACING) if (pose[part]) pose[part] *= -1;
    }
    if (clock < laughing)
      Object.assign(pose, { joy: 1, doze: 0, brows: 0, mouthWidth: 11, mouthCurve: 7, mouthOpen: 7 });
    if (looking && (mood === "listening" || mood === "hello" || mood === "found" || mood === "pointing")) {
      pose.faceX = (pose.faceX ?? 0) * 0.4 + looking[0] * 5;
      pose.lookX = looking[0] * 3;
      pose.lookY = looking[1] * 2.5;
    }

    // In steps this small a spring does the same whatever the screen's speed is.
    const steps = max(1, Math.ceil(seconds * temper.speed * 260));
    const dt = (seconds * temper.speed) / steps;
    const loose = 2.4 ** (1 - temper.bounce);
    const s = springs;
    for (let i = 0; i < steps; i++) {
      for (const part of Object.keys(PARTS) as Part[]) {
        const [rest, stiffness, damping] = PARTS[part];
        pull(s[part], pose[part] ?? rest, stiffness, damping * (STEADY.has(part) ? 1 : loose), dt);
      }
      const rising = (s.y.x - lastY) / dt;
      lastY = s.y.x;
      const flick = (s.lean.v * -0.24 + s.tilt.v * -0.12 + rising * 0.045 + s.squash.v * 7) * temper.wobble;
      pull(tip, clamp(flick, -44, 44), 95, 6.5 * loose, dt);
      pull(tipBehind, tip.x, 70, 9, dt);
      pull(swing, clamp((s.lean.v * -0.05 - rising * 0.012) * temper.pages, -4, 6), 80, 9 * loose, dt);
      pull(ground, min(0, s.y.x + 7), 420, 30, dt);
    }
    if (clock > blink.next) {
      blink = { since: 0, next: clock + (Math.random() < 0.2 ? 0.32 : 2 + Math.random() * 3.2) };
    }
    blink.since += seconds;
    draw();
  }

  function draw() {
    const p = parts;
    const v = Object.fromEntries(Object.entries(springs).map(([part, { x }]) => [part, x])) as Record<Part, number>;
    const tall = v.squash;
    const wide = (1 / sqrt(tall)) * (1 + (1 - tall) * 0.35);
    const air = clamp(-v.y / 44);
    // One foot swings forward in the air while the other pushes back along the ground.
    const step = (i: number) => clock * RUN + i * PI;
    const up = v.y - LIFT * tall - v.stride * abs(cos(clock * RUN)) * 6;

    move(p.shadow, `translate(${f(v.x * 0.6)} 0) scale(${f((1 - air * 0.28) * wide)} 1)`);
    show(p.shadow, 0.13 - air * 0.06);
    move(p.root, `translate(${f(v.x)} ${f(up)}) rotate(${f(v.lean)}) scale(${f(wide)} ${f(tall)})`);
    SIDES.forEach((side, i) => {
      const x = side * FOOT;
      const y = min(0, ground.x) - v.stride * max(0, sin(step(i))) * 17;
      const footX = x * (1 - v.stride * 0.45) + v.x * 0.25 - v.stride * way * cos(step(i)) * 23;
      const turn = side * air * 13 - v.stride * way * cos(step(i)) * 14;
      move(p.feet[i]!, `translate(${f(footX)} ${f(y)}) rotate(${f(turn)} 0 -14)`);
      const leg = `M${f(x * 0.92 + v.x)} ${f(up - 20 * tall)}L${f(footX)} ${f(y - 11)}`;
      p.legs[i]!.forEach((line) => line.setAttribute("d", leg));
    });

    drawLeaf(v);
    drawFace(v);
    drawHands(v);
    drawAir(v);
    drawGround();
  }

  function drawGround() {
    const { depth, hole } = diving ? dive(diving, dived) : { depth: 0, hole: 0 };
    const [rx, ry] = [f(78 * hole), f(11 * hole)];
    set(parts.hole, { rx, ry });
    show(parts.hole, hole * 0.45);
    move(parts.all, `translate(0 ${f(depth)})`);
    if (!diving) return parts.cut.removeAttribute("clip-path");
    // While he's all above the ground his feet can be a little in front of it.
    const near = depth > 0 ? 0 : 12;
    parts.ground.setAttribute("d", `M-400-600H400V${near}H${rx}A${rx} ${ry} 0 0 1 ${-rx} ${near}H-400Z`);
    parts.cut.setAttribute("clip-path", `url(#${parts.id}-ground)`);
    show(parts.shadow, depth === 0 ? 0.13 * (1 - hole) : 0);
  }

  function drawLeaf(v: Record<Part, number>) {
    const bent = (trail: number) => {
      const x = trail + v.bend * temper.droop;
      return x < 0 ? -soft(-x, 18, 30) : soft(x, 38, 46);
    };
    const near = bent(tip.x);
    const far = bent(tipBehind.x);
    parts.body.setAttribute("d", drop(near));
    const fan = max(-0.45, v.fan * temper.pages);
    const riffle = v.riffle * temper.pages;
    PAGES.forEach(({ turn, shift, group }, i) => {
      const { page, shape } = parts.pages[i]!;
      const back = turn / PAGES[0].turn;
      // The cover opens ahead of the pages, so that none of them can pass it.
      const flutter =
        group === 0 ? 8 + 0.525 * sin(clock * 2.1) : max(0, sin(clock * 4.2 + group * 1.25)) ** 2 * 5 + back * 2;
      const angle = soft(max(0.6, turn * (1 + fan) + riffle * flutter + swing.x * back), 20, 29);
      shape.setAttribute("d", drop(mix(near, far, back)));
      move(page, `translate(${f(shift * (1 + fan * 0.3))} 0) rotate(${f(angle)} 0 -9)`);
    });
  }

  function drawFace(v: Record<Part, number>) {
    move(parts.face, `translate(${f(v.faceX)} ${f(v.faceY)}) rotate(${f(v.tilt * 0.45)} 0 ${FACE})`);
    const { since } = blink;
    const lid = since < 0.07 ? 1 - since / 0.07 : since < 0.2 ? ease((since - 0.07) / 0.13) : 1;
    // Open, shut with a smile, and shut asleep, each as much as it is.
    const joy = clamp(v.joy);
    const doze = clamp(v.doze) * (1 - joy);
    const awake = 1 - joy - doze;
    const { height } = EYE;
    for (const { side, eye, ball, shine, glint } of parts.eyes) {
      const open = max(0.02, v.eyes * (side < 0 ? v.eyeLeft : v.eyeRight) * lid);
      const shut = height * 0.3 * (1 - open);
      const top = 1.33 * (awake * (shut - height * open) - joy * height * 0.95 + doze * height * 0.25);
      const bottom = 1.33 * (awake * (shut + height * open) - joy * height * 0.6 + doze * height * 0.55);
      const width = f(EYE.width * (1 + (1 - min(1, open)) * 0.12 + joy * 0.12 + doze * 0.08));
      const y = joy * height * 0.35;
      const [upper, lower] = [f(y + top), f(y + bottom)];
      ball.setAttribute(
        "d",
        `M${-width} ${f(y)}C${-width} ${upper} ${width} ${upper} ${width} ${f(y)}C${width} ${lower} ${-width} ${lower} ${-width} ${f(y)}Z`,
      );
      move(eye, `translate(${f(side * EYE.x + v.lookX * 1.1)} ${f(FACE - 1 + v.lookY * 1.1)})`);
      const seen = clamp((awake * open - 0.35) * 2.4);
      show(shine, seen);
      show(glint, seen);
      set(shine, { cx: f(v.lookX * 0.55 - 3.6), cy: f(v.lookY * 0.45 - 5.25 * open) });
      set(glint, { cx: f(v.lookX * 0.3 + 4.2), cy: f(v.lookY * 0.3 + 6.8 * open) });
    }
    SIDES.forEach((side, i) => {
      const raised = i ? v.browRight : v.browLeft;
      const brow = parts.brows[i]!;
      show(brow, clamp(v.brows));
      const at = `${f(side * EYE.x + v.lookX * 0.8)} ${f(FACE - 25 - max(0, raised) * 0.45)}`;
      move(brow, `translate(${at}) rotate(${f(side * raised * -0.9)})`);
      show(parts.cheeks[i]!, clamp(v.blush));
    });

    const y = FACE + 17;
    const x = v.mouthX;
    const half = max(1, v.mouthWidth);
    const curve = f(y + v.mouthCurve);
    const open = max(0, v.mouthOpen);
    const lip = f(y + v.mouthCurve + open * 1.5);
    const [left, right] = [f(x - half), f(x + half)];
    const d = `M${left} ${y}C${f(x - half * 0.6)} ${curve} ${f(x + half * 0.6)} ${curve} ${right} ${y}C${f(x + half * 0.75)} ${lip} ${f(x - half * 0.75)} ${lip} ${left} ${y}Z`;
    parts.mouth.setAttribute("d", d);
    parts.inMouth.setAttribute("d", d);
    // Out of sight behind his hands.
    show(parts.mouth, 1 - clamp(v.tuck * 1.6 - 0.5));
    set(parts.tongue, { cx: f(x), cy: f(y + v.mouthCurve * 0.8 + open * 1.15) });
    show(parts.tongue, clamp((open - 3) / 3));
  }

  function drawHands(v: Record<Part, number>) {
    const book = clamp(v.book, 0, 1.15);
    const pad = clamp(v.pad, 0, 1.15);
    SIDES.forEach((side, i) => {
      const length = (i ? v.reachRight : v.reachLeft) * ARM_LENGTH;
      const at = (part: number) => f((length * part) / 47);
      const arm = parts.arms[i]!;
      arm.setAttribute("d", `M0 0C${at(6)}-15 ${at(28)}-17 ${at(47)} 0C${at(28)} 14 ${at(6)} 12 0 0Z`);
      const x = mix(SHOULDER[0] - 9 * book - (i ? 0 : 6 * pad), TUCKED[0], v.tuck);
      const y = mix(SHOULDER[1] + 6 * book + (i ? 0 : 9 * pad), TUCKED[1], v.tuck);
      const angle = 74 - (i ? v.armRight : v.armLeft);
      move(arm, `translate(${f(side * x)} ${f(y)}) scale(${side} 1) rotate(${f(angle)})`);
    });

    show(parts.book, clamp(book * 3));
    move(parts.book, `translate(${f(v.faceX * 0.2)} ${f(-1 - (1 - book) * 8)}) scale(${f(mix(0.45, 0.8, book))})`);
    const over = mood === "reading" ? ease(((time % 3.6) - 3) / 0.55) : 0;
    const x = 49 * cos(over * PI);
    const high = sin(over * PI);
    const y = -51 - 27 * high;
    parts.turning.setAttribute(
      "d",
      `M0-38C${f(x * 0.35)} ${f(-46 - 24 * high)} ${f(x * 0.7)} ${f(y - 5)} ${f(x)} ${f(y)}L${f(x)} ${f(y + 36)}C${f(x * 0.7)} ${f(y + 32)} ${f(x * 0.35)} -8 0-4Z`,
    );
    show(parts.turning, over > 0 && over < 1 ? 1 : 0);

    const point = pencil(mood === "writing" ? time : written);
    show(parts.pad, clamp(pad * 3));
    show(parts.pen, clamp(pad * 3));
    const grown = mix(0.55, 1, pad);
    move(parts.pad, `translate(0 ${f(1 - (1 - pad) * 8)}) scale(${f(PAD_SIZE * grown)})`);
    move(parts.pen, `translate(${f(point.x)} ${f(point.y)}) scale(${f(0.74 * grown)})`);
    parts.ink.forEach((line, i) => {
      const done = point.written[i]!;
      line.setAttribute("stroke-dashoffset", String(f(1 - done)));
      show(line, done > 0.01 ? 1 : 0);
    });
  }

  function drawAir(v: Record<Part, number>) {
    const thought = clamp(v.thought, 0, 1.15);
    show(parts.thought, clamp(thought * 2.5));
    move(parts.thought, `translate(66 ${f(-150 + sin(clock * 1.4) * 2)}) scale(${f(max(0.01, thought))})`);
    move(parts.cloud, `translate(30 ${f(-40 + sin(clock * 1.4 + 0.8) * 1.5)})`);
    parts.dots.forEach((dot, i) => {
      const up = max(0, sin(clock * 3.4 - i * 0.85));
      dot.setAttribute("cy", String(f(-up * 5)));
      show(dot, 0.45 + up * 0.55);
    });
    parts.sounds.forEach((wave, i) => {
      const loud = 0.5 + 0.5 * sin(clock * 4 - i * 1.15);
      show(wave, clamp(v.sounds) * (0.25 + loud * 0.75));
      move(wave, `translate(96 -104) scale(${f(0.9 + loud * 0.12)})`);
    });
    parts.snores.forEach((z, i) => {
      const up = (clock * 0.36 + i / 3) % 1;
      show(z, clamp(v.snores) * sin(up * PI) * 0.95);
      const at = `${f(86 + up * 34 + sin(up * 7) * 5)} ${f(-138 - up * 58)}`;
      move(z, `translate(${at}) rotate(${f(-8 + sin(up * 6) * 10)}) scale(${f(0.45 + up * 0.75)})`);
    });
    const since = mood === "found" ? (time % 2.6) - 0.32 : -1;
    parts.confetti.forEach((leaf, i) => {
      if (since <= 0 || since >= 1.5) return show(leaf, 0);
      const angle = -PI / 2 + (i - 5.5) * 0.27;
      const speed = (165 + ((i * 37) % 60)) * since;
      show(leaf, clamp((1.5 - since) * 2) * clamp(since * 9));
      const x = cos(angle) * speed * (1 - since * 0.22);
      const y = -95 + sin(angle) * speed * 1.15 + 150 * since * since;
      move(leaf, `translate(${f(x)} ${f(y)}) rotate(${f(i * 47 + since * (i % 2 ? 260 : -230))})`);
    });
  }

  step(1 / 60);
  return {
    step,
    setMood(next) {
      if (next !== "diving") diving = null;
      if (next === mood || !(next in MOODS)) return;
      if (mood === "writing") written = time;
      mood = next;
      temper = temperOf(next);
      time = next === "writing" ? written : 0;
      nextGlance = 0;
      springs.squash.v -= 0.9;
    },
    look(at) {
      looking = at && [clamp(at[0], -1), clamp(at[1], -1)];
    },
    nod() {
      springs.squash.v -= 0.5;
      springs.tilt.v += (Math.random() - 0.5) * 32;
    },
    run(next) {
      way = next;
      this.setMood("running");
    },
    dive(next) {
      this.setMood("diving");
      diving = next;
      dived = 0;
      // Crouches before he jumps.
      if (next === "in") springs.squash.v -= 3.5;
      draw();
    },
    diveTo(part) {
      // Bends his knees as he lands.
      if (diving === "out" && dived <= 0.72 && part > 0.72) springs.squash.v -= 4;
      dived = part;
    },
    turnPage() {
      // Straight to where he turns it, and on from there.
      if (mood === "reading") time = Math.floor(time / 3.6) * 3.6 + 2.95;
    },
    setPace(next) {
      pace = next;
    },
    poke() {
      springs.squash.v -= 5;
      springs.lean.v += Math.random() < 0.5 ? -65 : 65;
      laughing = clock + 1.1;
    },
  };
}

/** One clock for every Spring on the screen. It stops when there are none. */
type Moving = Pick<Rig, "step">;
const moving = new Set<Moving>();
let last = 0;
let ticking = false;
function tick(now: number) {
  if (moving.size === 0) {
    ticking = false;
    last = 0;
    return;
  }
  requestAnimationFrame(tick);
  // After a pause, he carries on from where he was.
  const seconds = last ? min(0.05, (now - last) / 1000) : 1 / 60;
  last = now;
  for (const rig of moving) rig.step(seconds);
}
/** Sets him moving, and gives back a way to stop him. */
export function play(rig: Moving): () => void {
  moving.add(rig);
  if (!ticking) requestAnimationFrame(tick);
  ticking = true;
  return () => void moving.delete(rig);
}
