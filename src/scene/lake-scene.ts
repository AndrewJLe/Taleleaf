import type { Mode } from "@/lib/settings";
import { type Bird, drawBird, flyFlock, type Flock, makeFlock } from "./birds";
import { type Colour, COLOURS, cssName, declare, PALETTES } from "./colours";
import { blend, clamp, cubic, gentle, lerp, smooth } from "./maths";
import { glow, HORIZON, reach, resting, SUNS } from "./sun";

/** Seconds for the sun to set and rise, and for the light to go and come back. */
const SETTING = 2.1;
const RISING = 2.5;
const NIGHTFALL = 2.4;
const DAYBREAK = 2.5;

/** The lake: where it starts in the drawing, and how much of it the canvas covers. */
const SHORE = 634;
const DEPTH = 176;

/** Words cross over in the middle of a change, when what's behind them does. */
const WORDS = new Set<Colour>(["ink", "muted", "brand", "panelMuted", "onButton", "bank"]);

/** Where the church ends and the houses east of it begin, and where the boat is moored. */
const CHURCH_ENDS = 768;
const EAST_STARTS = 786;
const BOAT = 1042;

/** Frames a second. It's behind something being read for hours, so it goes easy on the battery. */
const PACE = 30;
/** And while nothing is passing by. Reeds and ripples are slow enough that it can't be told apart. */
const QUIET_PACE = 15;

const HULL = "M-42 -6c20 4 62 4 84 -1c-5 12 -12 17 -20 17h-42c-10 0 -17 -5 -22 -16Z";

type Event = "low birds" | "high birds" | "gust" | "star";
const DAY: Event[] = ["low birds", "gust", "high birds", "gust"];
const NIGHT: Event[] = ["gust", "star", "gust"];
const LASTS: Record<Event, number> = { gust: 6.5, "low birds": 19, "high birds": 23, star: 2 };

const RIPPLES = Array.from({ length: 34 }, (_, i) => ({
  x: (i * 397) % 1440,
  y: 8 + ((i * 61) % 160),
  width: 14 + ((i * 37) % 46),
  life: 6 + ((i * 1.7) % 5),
  at: (i * 2.3) % 9,
}));

export interface LakeScene {
  /** Lets the sun set, then rise again in another mode. */
  go(mode: Mode): void;
  /** Whether anyone can see it. Out of sight, it finishes any change and then rests. */
  setVisible(visible: boolean): void;
  stop(): void;
}

/**
 * Brings Lakeside.tsx to life. One clock moves the sun, the light, the water, the birds and the wind,
 * so that they always agree. With `still`, nothing moves and modes change at once. `column` is how wide the
 * words in front of it are.
 */
export function startLakeScene(root: HTMLElement, mode: Mode, still: boolean, column: number): LakeScene {
  const find = <T extends Element = HTMLElement>(part: string) => root.querySelector<T>(`[data-part="${part}"]`)!;
  const all = (name: string) => [...root.querySelectorAll<HTMLElement>(`[${name}]`)];

  const stage = find("stage");
  const sunEl = find("sun");
  const glowEl = find("glow");
  const duskEl = find("dusk");
  const dawnEl = find("dawn");
  const dimEl = find("dim");
  const starEl = find("shooting-star");
  const waterEl = find<HTMLCanvasElement>("water");
  const airEl = find<HTMLCanvasElement>("air");
  const water = waterEl.getContext("2d")!;
  const air = airEl.getContext("2d")!;
  const mirrorEl = document.createElement("canvas");
  const mirror = mirrorEl.getContext("2d")!;

  const blades = [...root.querySelectorAll<SVGElement>("[data-tuft]")].map((el) => ({
    el,
    x: Number(el.dataset.tuft),
    y: Number(el.dataset.foot),
  }));
  const hull = new Path2D(HULL);

  let clock = 0;

  // ---- Size. `u` is one unit of the drawing, and `lift` how much sky is cropped off its top.

  let width = 0;
  let u = 1;
  let dpr = 1;
  let left = 0;
  let lift = 0;

  function measure() {
    width = root.clientWidth;
    // It's as wide as it has to be to fill the height too. See --lk-u.
    u = airEl.getBoundingClientRect().width / 1440;
    left = width / 2 - 720 * u;
    lift = -stage.offsetTop;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    airEl.width = waterEl.width = mirrorEl.width = Math.round(1440 * u * dpr);
    airEl.height = Math.round(760 * u * dpr);
    waterEl.height = mirrorEl.height = Math.round(DEPTH * u * dpr);
    part();
  }

  // The words would cover the middle of the village, so its two halves move apart to stand either side of them.
  // Where there's no room beside them, it stays whole and shows faintly behind.

  const halves = (["lk-village", "lk-dark-village", "lk-smoke-all"] as const).flatMap((id) => {
    const group = root.querySelector<SVGGElement>(`#${id}`);
    if (!group) return [];
    const half = (side: string) => {
      const made = group.querySelector<SVGGElement>(`:scope > [data-half="${side}"]`);
      if (made) return made;
      const g = document.createElementNS("http://www.w3.org/2000/svg", "g");
      g.dataset.half = side;
      return g;
    };
    const [west, east] = [half("west"), half("east")];
    const things = ([...group.children] as SVGGraphicsElement[]).filter(
      (el) => el !== west && el !== east && el.tagName !== "defs",
    );
    const middles = things.map((el) => {
      const { x, width } = el.getBBox();
      const { a, e } = el.transform.baseVal.consolidate()?.matrix ?? { a: 1, e: 0 };
      return a * (x + width / 2) + e;
    });
    things.forEach((el, i) => (middles[i]! < CHURCH_ENDS ? west : east).append(el));
    group.append(west, east);
    return [{ west, east }];
  });
  let boat = BOAT;
  let apart = false;

  function part() {
    const beside = (width - column) / 2 / u;
    const half = column / 2 / u;
    apart = beside > 60;
    const by = apart ? [720 - half - 22 - CHURCH_ENDS, 720 + half + 26 - EAST_STARTS] : [0, 0];
    for (const { west, east } of halves) {
      west.setAttribute("transform", `translate(${Math.min(0, by[0]!)} 0)`);
      east.setAttribute("transform", `translate(${Math.max(0, by[1]!)} 0)`);
    }
    boat = apart ? Math.max(BOAT, 720 + half + Math.min(150, beside * 0.45)) : BOAT;
    pictures.clear();
    flat.clear();
    loadPicture("dark");
    loadPicture(day);
  }
  const resized = new ResizeObserver(() => {
    measure();
    draw(0);
  });
  resized.observe(root);
  resized.observe(stage);

  // ---- Light. `day` is the daytime palette, and `night` how far the page is from it to the dark one. Every colour
  // comes from those two, so none can change ahead of the rest or all at once.

  let day: Mode = mode === "dark" ? "light" : mode;
  let night = mode === "dark" ? 1 : 0;
  let ramp: { from: number; to: number; at: number; lasts: number } | null = null;
  let painted = "";
  let wearing: Mode | null = null;

  function turn(to: 0 | 1, lasts: number) {
    if (ramp ? ramp.to === to : night === to) return;
    ramp = { from: night, to, at: clock, lasts: lasts * Math.max(0.35, Math.abs(to - night)) };
  }

  const colour = (name: Colour) =>
    blend(PALETTES[day][name], PALETTES.dark[name], WORDS.has(name) ? smooth((night - 0.36) / 0.28) : night);

  // The scenery is drawn twice, night over day, and only its opacity changes. That's far cheaper than recolouring
  // every shape. What moves, and the page's own words and buttons, are recoloured.
  const nights = all("data-night");
  const days = all("data-day");
  const starry = all("data-stars");
  const live = all("data-live").map((el) => ({ el, names: el.dataset.live!.split(" ") as Colour[] }));

  function paint() {
    if (ramp) {
      const p = (clock - ramp.at) / ramp.lasts;
      night = lerp(ramp.from, ramp.to, gentle(p));
      if (p >= 1) {
        night = ramp.to;
        ramp = null;
      }
    }
    const now = `${day} ${night}`;
    if (now === painted) return;
    painted = now;
    if (day !== wearing) {
      wearing = day;
      for (const name of COLOURS) root.style.setProperty(cssName(name), PALETTES[day][name]);
    }
    // What can't be seen isn't animated or drawn either.
    const show = (el: HTMLElement, opacity: number) => {
      el.style.opacity = String(opacity);
      el.style.visibility = opacity > 0 ? "" : "hidden";
    };
    for (const el of nights) show(el, night);
    // Once night has nearly covered the day, the day goes too. Its edges would show as a pale outline.
    for (const el of days) show(el, 1 - smooth((night - 0.86) / 0.13));
    for (const el of starry) show(el, smooth((night - 0.45) / 0.55));
    for (const { el, names } of live) for (const name of names) el.style.setProperty(cssName(name), colour(name));
  }

  // ---- The sun, or the moon in the dark. It sets on the right, and the next one rises on the left.

  const down = (y: number) => lift + (y / HORIZON) * (HORIZON * u - lift);
  const restingAt = (m: Mode) => {
    const rest = resting(m, width, column);
    const y = "units" in rest ? rest.units * u : down(rest.down * HORIZON);
    return { x: rest.x * width, y };
  };

  let shown = mode;
  let next = mode;
  let phase: "rest" | "setting" | "night" | "rising" = "rest";
  let phaseAt = 0;
  let from = { x: 0, y: 0 };
  let sun = restingAt(mode);
  let sunColour: number[] = SUNS[mode].rgb;
  let warmth = 0;
  let dusk = 0;
  let dawn = 0;

  function enter(to: typeof phase) {
    phase = to;
    phaseAt = clock;
  }

  function moveSun(dt: number) {
    const t = clock - phaseAt;
    const horizon = HORIZON * u;
    if (phase === "setting") {
      const p = clamp(t / SETTING);
      const q = p < 0.5 ? 2 * p * p : 1 - 2 * (1 - p) ** 2;
      const e = lerp(p, q, 0.86);
      sun = {
        x: cubic([from.x, Math.max(from.x, width * 0.22), width * 0.86, width * 0.905], e),
        y: cubic([from.y, down(-10), down(-70), horizon], e),
      };
      // The light starts to go as it nears the hills, and goes on going for a while after.
      if (p > 0.5) turn(1, NIGHTFALL);
      if (p >= 1) enter("night");
    } else if (phase === "night") {
      sun = { x: width, y: horizon + 90 * u };
      turn(1, NIGHTFALL);
      // Only in full darkness can the daytime colours be swapped unseen.
      if (next === "dark" ? night > 0.7 : night === 1) {
        shown = next;
        if (next !== "dark") day = next;
        warmth = 0;
        enter("rising");
      }
    } else if (phase === "rising") {
      if (shown !== "dark") turn(0, DAYBREAK);
      const p = clamp(t / RISING);
      const e = 1 - (1 - p) ** 2.6;
      const rest = restingAt(shown);
      const rise = Math.min(rest.x, width * 0.045);
      sun = { x: cubic([rise, rise, lerp(rise, rest.x, 0.6), rest.x], e), y: lerp(horizon, rest.y, e) };
      if (p >= 1) enter("rest");
    } else {
      sun = restingAt(shown);
    }

    // The sun warms and grows a little as it sets.
    const look = SUNS[shown];
    const isSun = shown !== "dark";
    const ease = dt ? 1 - Math.exp(-dt * 4) : 1;
    const warm = isSun && phase === "setting" ? smooth((sun.y / u - 170) / 260) : 0;
    warmth += (warm - warmth) * ease;
    const size = look.size * (1 + warmth * 0.16);
    sunColour = look.rgb.map((v, i) => Math.round(lerp(v, [255, 214, 150][i]!, warmth)));
    place(sunEl, size);
    sunEl.style.background = `rgb(${sunColour.join(" ")})`;
    place(glowEl, size * reach(look) * 2);
    glowEl.style.background = glow(
      look,
      look.glow.map((v, i) => Math.round(lerp(v, [255, 190, 120][i]!, warmth))),
    );

    // Dusk gathers as it sinks and the night swallows it. Dawn glows as the next one comes up. Both ease towards where
    // they're heading, so changing your mind half way never makes the sky jump.
    const sinking = smooth((sun.y / u - 60) / 330) * smooth((t / SETTING - 0.3) / 0.55);
    const duskTo = !isSun ? 0 : phase === "setting" ? sinking : phase === "night" ? 1 : 0;
    const dawnTo = isSun && phase === "rising" ? smooth(t / 0.9) * (1 - smooth((t - 0.9) / 1.4)) * 0.7 : 0;
    dusk += (duskTo - dusk) * ease;
    dawn += (dawnTo - dawn) * ease;
    duskEl.style.opacity = String(dusk);
    dimEl.style.opacity = String(dusk * 0.8 * (1 - night));
    dawnEl.style.opacity = String(dawn);
  }

  function place(el: HTMLElement, size: number) {
    el.style.left = el.style.top = "0";
    el.style.width = el.style.height = `${size}px`;
    el.style.transform = `translate(${sun.x - size / 2}px, ${sun.y - size / 2}px)`;
  }

  // ---- What happens when. One thing at a time, with long quiet between, so as not to
  // draw the eye from the page.

  let act: { kind: Event; at: number; flock?: Flock } | null = null;
  let quietUntil = 6;
  let windAt = -99;
  let turns = 0;

  function direct() {
    if (act && clock > act.at + LASTS[act.kind]) {
      act = null;
      quietUntil = clock + 20;
    }
    if (act || clock < quietUntil || phase !== "rest") return;
    const plan = night > 0.5 ? NIGHT : DAY;
    const kind = plan[turns++ % plan.length]!;
    act = { kind, at: clock };
    if (kind === "low birds" || kind === "high birds") act.flock = makeFlock(kind === "low birds");
    if (kind === "gust") windAt = clock;
  }

  // ---- The lake.

  // The village in each palette, as a picture to reflect. Kept at the size it's used, as drawing it is slow.
  const pictures = new Map<Mode, HTMLImageElement>();
  const flat = new Map<Mode, HTMLCanvasElement>();

  function loadPicture(m: Mode) {
    if (pictures.has(m)) return;
    const art = new XMLSerializer().serializeToString(root.querySelector("#lk-village")!);
    const fills = (["wall", "wall2", "roof", "roof2", "door", "win", "tree", "tree2", "trunk"] as const).map(
      (name) => `.lk-${name}{fill:var(${cssName(name)})}`,
    );
    const css = `svg{${declare(PALETTES[m])}}${fills.join("")}.lk-treeL{fill:var(--lk-treeLight);opacity:.38}`;
    const image = new Image();
    image.onload = () => still && draw(0);
    image.src = `data:image/svg+xml,${encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="2160" height="264" viewBox="0 458 1440 176"><style>${css}</style>${art}</svg>`,
    )}`;
    pictures.set(m, image);
  }

  function reflection(m: Mode) {
    const image = pictures.get(m);
    const { width: w, height: h } = mirrorEl;
    if (!image?.complete || !image.naturalWidth) return null;
    let canvas = flat.get(m);
    if (canvas?.width !== w || canvas.height !== h) {
      canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      canvas.getContext("2d")!.drawImage(image, 0, 0, w, h);
      flat.set(m, canvas);
    }
    return canvas;
  }

  function drawWater(birds: Bird[]) {
    const k = u * dpr;
    const { width: w, height: h } = mirrorEl;
    // It has no size while it's hidden.
    if (!w || !h) return;
    const t = clock;

    // First, a still picture of what's above, upside down.
    mirror.setTransform(1, 0, 0, 1, 0, 0);
    mirror.clearRect(0, 0, w, h);
    mirror.setTransform(1, 0, 0, -1, 0, h);
    const byDay = night < 1 && reflection(day);
    const byNight = night > 0 && reflection("dark");
    if (byDay) mirror.drawImage(byDay, 0, 0);
    if (byNight) {
      mirror.globalAlpha = night;
      mirror.drawImage(byNight, 0, 0);
    }
    for (const bird of birds) {
      // The lower a bird flies, the closer it and its reflection come.
      mirror.setTransform(k, 0, 0, -k, 0, (2 * bird.water - SHORE) * k);
      mirror.globalAlpha = clamp(1.15 - bird.height / 95, 0.25, 1) * seen;
      drawBird(mirror, bird, colour("bird"), colour("bird"));
    }
    mirror.globalAlpha = 1;

    // Then that, a sliver at a time, each bent by waves that travel towards the shore.
    water.setTransform(1, 0, 0, 1, 0, 0);
    water.clearRect(0, 0, w, h);
    const sliver = Math.max(1, Math.round(dpr));
    // Only what shows beside the page.
    const start = Math.max(0, -left * dpr);
    const end = Math.min(w, (width - left) * dpr);
    const hidden = apart ? (column / 2) * dpr - 12 * k : 0;
    const shores: [number, number][] =
      hidden > 0
        ? [
            [start, w / 2 - hidden - start],
            [w / 2 + hidden, end - w / 2 - hidden],
          ]
        : [[start, end - start]];
    for (let y = 0; y < h; y += sliver) {
      const d = y / k;
      const near = d / DEPTH;
      const wave =
        Math.sin(d * 0.34 - t * 1.25) +
        0.7 * Math.sin(d * 0.15 - t * 0.7 + 1.3) +
        0.45 * Math.sin(d * 0.61 - t * 1.9 + 4);
      const source = y + Math.sin(d * 0.27 - t * 1.05) * (0.5 + near * 3) * k;
      water.globalAlpha = 0.5 * (1 - smooth((near - 0.12) / 0.86)) * (0.9 + 0.1 * Math.sin(d * 0.42 - t * 1.25 + 0.8));
      const bend = wave * (0.35 + near * 2.6) * k;
      const from = clamp(source, 0, h - sliver);
      for (const [x, wide] of shores) water.drawImage(mirrorEl, x, from, wide, sliver, x + bend, y, wide, sliver);
    }
    water.setTransform(k, 0, 0, k, 0, 0);

    // Light lying on the water under the sun or moon.
    const above = 1 - smooth((sun.y / u - 400) / 80);
    if (above > 0.01) {
      const x = (sun.x - left) / u;
      const rgb = sunColour.join(" ");
      const pool = water.createRadialGradient(0, 0, 0, 0, 0, 1);
      pool.addColorStop(0, `rgb(${rgb} / ${lerp(0.42, 0.2, night) * above})`);
      pool.addColorStop(1, `rgb(${rgb} / 0)`);
      water.save();
      water.globalAlpha = 1;
      water.translate(x, 40);
      water.scale(120 + 60 * clamp(sun.y / u / 420), 78);
      water.fillStyle = pool;
      water.fillRect(-1, -1, 2, 2);
      water.restore();
      water.fillStyle = `rgb(${rgb})`;
      for (let i = 0; i < 30; i++) {
        const swell = 0.5 + 0.5 * Math.sin(i * 1.9 - t * 1.1) * Math.sin(i * 0.7 + t * 0.6);
        water.globalAlpha = above * (1 - i / 30) * swell * lerp(0.55, 0.4, night);
        glint(
          x + Math.sin(i * 2.7 - t * 0.8) * (3 + i * 0.55),
          5 + i * 4.3 + i * i * 0.03,
          (9 + i * 1.5) * (0.35 + swell),
          0.95 + i * 0.02,
        );
      }
    }

    // Small ripples that appear, drift one way and fade.
    water.fillStyle = colour("ripple");
    for (const r of RIPPLES) {
      const p = ((t + r.at) % r.life) / r.life;
      const round = Math.floor((t + r.at) / r.life);
      water.globalAlpha = Math.sin(Math.PI * p) ** 1.5 * 0.8;
      glint(
        ((r.x + round * 211) % 1440) + p * 16,
        r.y,
        r.width * (0.5 + 0.5 * Math.sin(Math.PI * p)) * (0.7 + r.y / 190),
        0.75,
      );
    }

    // The boat and its reflection rock together.
    const bob = Math.sin(t * 0.85) * 1.5;
    const rock = Math.sin(t * 0.85 - 0.7) * 0.018;
    water.fillStyle = colour("boat");
    water.save();
    water.globalAlpha = 0.3;
    water.translate(boat + Math.sin(t * 1.25) * 0.8, 78 - bob);
    water.rotate(-rock);
    water.scale(1, -0.8);
    water.fill(hull);
    water.restore();
    water.save();
    water.globalAlpha = 1;
    water.translate(boat, 58 + bob);
    water.rotate(rock);
    water.fill(hull);
    water.restore();
  }

  function glint(x: number, y: number, rx: number, ry: number) {
    water.beginPath();
    water.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    water.fill();
  }

  // ---- The air: birds, wind and a shooting star.

  /** How much of the birds can be seen. They go home as night falls. */
  let seen = 1;
  let airUsed = false;

  function drawBirds(dt: number): Bird[] {
    if (airUsed) {
      air.setTransform(1, 0, 0, 1, 0, 0);
      air.clearRect(0, 0, airEl.width, airEl.height);
      airUsed = false;
    }
    const leaving = next === "dark" || night > 0.02 || phase === "setting";
    seen = clamp(seen + (leaving ? -dt * 0.75 : dt * 0.6));
    if (!act?.flock || !seen) return [];
    const low = act.kind === "low birds";
    const birds = flyFlock(act.flock, low, clock - act.at, dt);
    if (!low) for (const bird of birds) bird.y += lift / u;
    air.setTransform(u * dpr, 0, 0, u * dpr, 0, 0);
    air.globalAlpha = seen;
    for (const bird of birds) drawBird(air, bird, colour("bird"), colour("birdFar"));
    airUsed = true;
    return low ? birds : [];
  }

  function blow() {
    for (const { el, x, y } of blades) {
      // The wind crosses from left to right.
      const t = clock - windAt - (x / 1440) * 2.1;
      const gust = t > 0 && t < 4.6 ? smooth(t / 0.9) * (1 - smooth((t - 1.6) / 3)) : 0;
      const flutter = 3.4 * Math.sin(clock * 5.2 + x * 0.05) + 1.6 * Math.sin(clock * 8.3 + x * 0.11);
      const lean = Math.sin(clock * 0.8 + x * 0.013) * 0.9 + gust * (9 + flutter);
      el.setAttribute("transform", `translate(${x} ${y}) rotate(${lean.toFixed(2)})`);
    }
    const p = act?.kind === "star" ? (clock - act.at) / 0.9 : 1;
    starEl.style.opacity = String(p < 1 ? Math.sin(Math.PI * p) : 0);
    starEl.style.transform = `rotate(24deg) translateX(${p * 380}px)`;
  }

  // ---- Running it.

  // Clouds, smoke, stars and fireflies are animated in lakeside.css, but keep time with everything else. Left to
  // themselves they'd have the whole picture drawn again for every frame the screen can show.
  const small = root.getAnimations({ subtree: true });
  if (!still) for (const animation of small) animation.pause();

  function draw(dt: number) {
    clock += dt;
    if (dt) for (const animation of small) animation.currentTime = Number(animation.currentTime) + dt * 1000;
    paint();
    moveSun(dt);
    if (!still) direct();
    drawWater(drawBirds(dt));
    if (dt) blow();
  }

  let visible = true;
  let frame = 0;
  let last = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function loop(now: number) {
    // After a pause, carry on from where it was.
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
    last = now;
    draw(dt);
    if (visible || phase !== "rest" || ramp) {
      const pace = phase === "rest" && !ramp && !act?.flock ? QUIET_PACE : PACE;
      timer = setTimeout(() => (frame = requestAnimationFrame(loop)), 1000 / pace - 12);
    } else frame = last = 0;
  }
  function wake() {
    if (!still && !frame) frame = requestAnimationFrame(loop);
  }

  measure();
  sun = restingAt(mode);
  draw(0);
  wake();

  return {
    go(to) {
      next = to;
      loadPicture(to);
      if (still) {
        shown = to;
        if (to !== "dark") day = to;
        night = to === "dark" ? 1 : 0;
        draw(0);
        return;
      }
      // While one is setting, or it's night, all that changes is what rises next.
      if ((phase === "rest" || phase === "rising") && to !== shown) {
        from = sun;
        enter("setting");
      }
      wake();
    },
    setVisible(to) {
      visible = to;
      if (visible) wake();
    },
    stop() {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      resized.disconnect();
    },
  };
}
