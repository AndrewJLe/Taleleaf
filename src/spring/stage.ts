import type { SpringMood } from "./moods";
import { play, type Rig, rigUp } from "./rig";

/**
 * There's only one Spring. Places in the app that would like him each have a spot, and he's always at whichever is
 * wanted most. When that changes he runs off past the nearest edge of the box he's in, and in from the nearest edge
 * of the next. It works even if the first box is gone by then, because he's lifted out of it before it closes.
 */

export interface Spot {
  /** Holds him, and is as big as he should be. */
  readonly el: HTMLElement;
  /** How much he's wanted here, against other places on the same layer of the screen. */
  rank: number;
  mood: SpringMood;
  pace: number;
  /** Which was asked for last, between places that want him as much. */
  called: number;
  /** Told whether this is where he belongs for now, as soon as that's decided. He may still be on his way. */
  onHere: (here: boolean) => void;
}

/** How many times his own width he runs in a second. */
const SPEED = 5;
/** The least and most time that running in or out takes, in milliseconds. */
const LEAST = 280;
const MOST = 750;
/** Two spots this close, in pixels, are the same place to anyone looking. */
const SAME = 60;
/** How long after he was last seen somewhere he can still be shown leaving it, in milliseconds. */
const RECENT = 500;
const BOXES = "[data-spring-box], aside, dialog, .mark-menu";

interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}
interface Trip {
  animation: Animation;
  leaving: boolean;
}

const spots = new Set<Spot>();
/** Ones that have only just come into view. Until they hear otherwise, they act as if he belongs there. */
const untold = new Set<Spot>();
let calls = 0;
let spring: { svg: SVGSVGElement; rig: Rig } | null = null;
/** Whose spot he's at, even if he's on his way in or out, or it has just closed. */
let at: Spot | null = null;
/** Where he should be. */
let next: Spot | null = null;
let trip: Trip | null = null;
/** Holds him, over the page, while he runs. Its sides are those of the box he's running in or out of. */
let passage: HTMLElement | null = null;
/** Where he was last seen, and what he was in, for when that's gone before he can leave it. */
let last: { him: DOMRect; box: Box; boxes: HTMLElement[]; when: number } | null = null;
let seen = false;
let stop: (() => void) | null = null;
let scheduled = false;

/** Whether someone has asked for less movement. He still turns up where he's wanted, but doesn't run there. */
const still = () =>
  matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.dataset.themeMotion === "off";

/** The panels, cards, menus and dialogs around a spot, from the inside out. */
function boxesAround(el: HTMLElement): HTMLElement[] {
  const all: HTMLElement[] = [];
  for (let at = el.parentElement; at; at = at.parentElement) if (at.matches(BOXES)) all.push(at);
  return all;
}
/** What he runs in and out of: the first of some boxes that's still there, or else the whole screen. */
function sidesOf(boxes: HTMLElement[]): Box {
  const box = boxes.find(showing)?.getBoundingClientRect();
  return {
    left: Math.max(box?.left ?? 0, 0),
    top: Math.max(box?.top ?? 0, 0),
    right: Math.min(box?.right ?? innerWidth, innerWidth),
    bottom: Math.min(box?.bottom ?? innerHeight, innerHeight),
  };
}
const inside = (r: DOMRect, box: Box) =>
  r.width > 0 && r.right > box.left && r.left < box.right && r.bottom > box.top && r.top < box.bottom;
const showing = (el: HTMLElement) =>
  el.isConnected &&
  el.getBoundingClientRect().width > 0 &&
  (el.checkVisibility?.({ visibilityProperty: true }) ?? true);
/** Which layer of the screen something's on. What's underneath is covered, however much it wants him. */
const layerOf = (el: HTMLElement) => (el.closest("dialog, :popover-open") ? 3 : el.closest("[data-over]") ? 2 : 1);

/** The spot that wants him most: on the highest layer, then by rank, then whichever asked last. */
export function mostWanted<T extends { layer: number; rank: number; called: number }>(all: T[]): T | undefined {
  return all.sort((a, b) => b.layer - a.layer || b.rank - a.rank || b.called - a.called)[0];
}
const best = () =>
  mostWanted(
    [...spots]
      .filter(({ el }) => showing(el))
      .map((spot) => ({ spot, layer: layerOf(spot.el), rank: spot.rank, called: spot.called })),
  )?.spot ?? null;

/** Looks again at where he should be, once whatever is changing on the page has changed. */
function schedule() {
  if (scheduled) return;
  scheduled = true;
  requestAnimationFrame(() => {
    scheduled = false;
    decide();
  });
}

function decide() {
  const wanted = best();
  if (wanted !== next) {
    if (next) untold.add(next);
    next = wanted;
    next?.onHere(true);
  }
  // One that's hidden keeps its room, so that he can be there as soon as it's back.
  for (const spot of untold) if (spot !== next && spots.has(spot) && showing(spot.el)) spot.onHere(false);
  untold.clear();
  // On his way out, he'll go on to wherever's next once he's gone.
  if (trip?.leaving || (next === at && (!at || spots.has(at)))) return;
  if (!at) return arrive();
  if (next && last && !trip) {
    const there = next.el.getBoundingClientRect();
    const near = Math.abs(there.left - last.him.left) < SAME && Math.abs(there.bottom - last.him.bottom) < SAME;
    if (near) return settle(next);
  }
  depart();
}

/** Notes where he is on the screen, unless what he's in has gone already. */
function remember() {
  if (!at || !spring || !showing(at.el)) return;
  const him = spring.svg.getBoundingClientRect();
  if (him.width === 0) return;
  const boxes = boxesAround(at.el);
  last = { him, box: sidesOf(boxes), boxes, when: performance.now() };
}

function halt() {
  trip?.animation.cancel();
  trip = null;
}

/** Holds him over the page, seen only between the sides of a box. */
function hold(spot: Spot, him: DOMRect, box: Box) {
  const { svg } = spring!;
  halt();
  passage ??= Object.assign(document.createElement("div"), { ariaHidden: "true", className: "spring-passage" });
  // A dialog covers everything outside it, so he has to stay in one that's still open.
  const home = (spots.has(spot) && spot.el.closest<HTMLElement>("dialog[open]")) || document.body;
  if (passage.parentElement !== home) home.append(passage);
  if (svg.parentElement !== passage) passage.append(svg);
  Object.assign(passage.style, { left: `${box.left}px`, width: `${box.right - box.left}px` });
  Object.assign(svg.style, { left: `${him.left - box.left}px`, top: `${him.top}px`, width: `${him.width}px` });
}

/** Takes him out of a spot that's going, before the page is drawn without it. */
function lift(spot: Spot) {
  if (at === spot && last && spring && !passage?.contains(spring.svg)) hold(spot, last.him, last.box);
}

/** Keeps his feet on the spot he's running from or to, which can move as things around it open and close. */
function follow() {
  if (!trip || !at || !spots.has(at) || !showing(at.el) || !passage) return;
  const spot = at.el.getBoundingClientRect();
  spring!.svg.style.top = `${spot.top}px`;
  if (trip.leaving) return;
  const box = sidesOf(boxesAround(at.el));
  Object.assign(passage.style, { left: `${box.left}px`, width: `${box.right - box.left}px` });
  spring!.svg.style.left = `${spot.left - box.left}px`;
}

/** The nearest side of a box, and how far it is to be out of sight past it. */
function nearest(him: DOMRect, box: Box): { side: 1 | -1; far: number } {
  const middle = (him.left + him.right) / 2;
  return middle - box.left < box.right - middle
    ? { side: -1, far: box.left - him.right }
    : { side: 1, far: box.right - him.left };
}

function depart() {
  remember();
  const gone = () => {
    halt();
    at = null;
    spring!.svg.remove();
    passage?.remove();
    arrive();
  };
  // Something may have covered him a while ago. He'd seem to come out of nowhere if he ran from there now.
  if (!last || performance.now() - last.when > RECENT || still() || !inside(last.him, last.box)) return gone();
  // Out past the side of a box that has closed would be nowhere, so then it's the next one out.
  const { him } = last;
  const box = sidesOf(last.boxes);
  hold(at!, him, box);
  const { side, far } = nearest(him, box);
  spring!.rig.run(side);
  // He gets going, rather than setting off at full speed.
  run(0, far, "cubic-bezier(0.45, 0, 0.8, 0.7)", true, gone);
}

function arrive() {
  if (!next) return;
  spring ??= create();
  const him = next.el.getBoundingClientRect();
  const box = sidesOf(boxesAround(next.el));
  if (still() || !inside(him, box)) return settle(next);
  at = next;
  hold(at, him, box);
  const { side, far } = nearest(him, box);
  spring.rig.setPace(1);
  spring.rig.run(side < 0 ? 1 : -1);
  run(far, 0, "cubic-bezier(0.2, 0.55, 0.4, 1)", false, () => {
    settle(at!);
    decide();
  });
}

/** Puts him in a spot, to do whatever he's there to do. */
function settle(spot: Spot) {
  const { svg, rig } = spring!;
  halt();
  at = spot;
  Object.assign(svg.style, { left: "", top: "", width: "" });
  if (svg.parentElement !== spot.el) spot.el.append(svg);
  passage?.remove();
  remember();
  rig.setPace(spot.pace);
  rig.setMood(spot.mood);
  update();
}

function run(from: number, to: number, easing: string, leaving: boolean, done: () => void) {
  const { svg } = spring!;
  const time = (Math.abs(to - from) / (svg.clientWidth || 90) / SPEED) * 1000;
  const animation = svg.animate([{ transform: `translateX(${from}px)` }, { transform: `translateX(${to}px)` }], {
    duration: Math.max(LEAST, Math.min(MOST, time)),
    ...{ easing, fill: "both" as const },
  });
  trip = { animation, leaving };
  update();
  animation.onfinish = () => {
    if (trip?.animation !== animation) return;
    halt();
    done();
  };
}

/** Moves only while he can be seen, and holds still for someone who has asked for that. */
function update() {
  if (!spring) return;
  const { rig } = spring;
  const quiet = still();
  const moving = (seen || trip !== null) && !quiet;
  if (moving && !stop) {
    let frames = 0;
    stop = play({
      step(seconds) {
        rig.step(seconds);
        follow();
        if (++frames % 8) return;
        remember();
        // Nothing says so when a screen opens over him.
        if (at && !showing(at.el)) schedule();
      },
    });
  } else if (!moving && stop) {
    stop();
    stop = null;
  }
  // Lets every part come to rest, for a picture that holds still.
  if (quiet) for (let i = 0; i < 60; i++) rig.step(1 / 60);
}

function create() {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 260 260");
  svg.setAttribute("class", "spring");
  const rig = rigUp(svg, "idle");
  new IntersectionObserver((entries) => {
    seen = entries.at(-1)!.isIntersecting;
    update();
  }).observe(svg);
  matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change", update);
  svg.addEventListener("click", () => !still() && !trip && rig.poke());

  let bored: ReturnType<typeof setTimeout>;
  addEventListener(
    "pointermove",
    (e) => {
      if (e.pointerType !== "mouse" || !stop || !last) return;
      const { him } = last;
      rig.look([
        (e.clientX - him.left - him.width / 2) / Math.max(260, him.width),
        (e.clientY - him.top - him.height * 0.6) / Math.max(260, him.height),
      ]);
      clearTimeout(bored);
      bored = setTimeout(() => rig.look(null), 1800);
    },
    { passive: true },
  );
  return { svg, rig };
}

/** Makes a spot for him. Gives back what to call just before it goes. */
export function addSpot(spot: Spot): () => void {
  spot.called = ++calls;
  spots.add(spot);
  untold.add(spot);
  // A spot can be hidden, or shown again, without anything else being said.
  let shown = false;
  const watcher = new ResizeObserver(() => {
    const now = showing(spot.el);
    if (now === shown) return;
    shown = now;
    if (now) {
      spot.called = ++calls;
      untold.add(spot);
    } else {
      lift(spot);
    }
    schedule();
  });
  watcher.observe(spot.el);
  schedule();
  return () => {
    watcher.disconnect();
    if (at === spot) remember();
    spots.delete(spot);
    untold.delete(spot);
    lift(spot);
    schedule();
  };
}

/** Asks for him at a spot, over others that want him as much. */
export function call(spot: Spot) {
  spot.called = ++calls;
  schedule();
}

export function rankSpot(spot: Spot, rank: number) {
  if (spot.rank === rank) return;
  spot.rank = rank;
  call(spot);
}

export function setMood(spot: Spot, mood: SpringMood) {
  spot.mood = mood;
  if (at !== spot || trip || !spring) return;
  spring.rig.setMood(mood);
  update();
}

/** Does something with him, if he's at this spot and has got there. */
export function act(spot: Spot, what: (rig: Rig) => void) {
  if (at === spot && !trip && spring && !still()) what(spring.rig);
}

/** After anything that can cover a spot, or change how he moves. */
export function refresh() {
  schedule();
  update();
}
