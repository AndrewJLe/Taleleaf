// @vitest-environment jsdom
import { beforeEach, describe, expect, test, vi } from "vitest";
import { dive, MOODS, pencil, poseOf, type SpringMood, UNDER } from "@/spring/moods";
import { rigUp } from "@/spring/rig";

const moods = Object.keys(MOODS) as SpringMood[];
const FRAME = 1 / 120;

const drawing = () => document.createElementNS("http://www.w3.org/2000/svg", "svg");
/** Every number that places something, for each part that can be seen. */
const numbers = (svg: SVGSVGElement) =>
  [...svg.querySelectorAll("*")].map((el) =>
    Number(el.getAttribute("opacity") ?? 1) < 0.3
      ? []
      : ((el.getAttribute("transform") ?? "").match(/-?[\d.]+/g)?.map(Number) ?? []),
  );

describe("Spring", () => {
  beforeEach(() => {
    // The same every time, so that a failure can be repeated.
    let seed = 7;
    vi.spyOn(Math, "random").mockImplementation(() => (seed = (seed * 16807) % 2147483647) / 2147483647);
  });

  test("never goes missing or jumps, whatever he's asked to do and when", () => {
    const svg = drawing();
    const rig = rigUp(svg, "idle");
    let before = numbers(svg);
    let earlier = before;
    let worst: { by: number; mood?: string; part?: string } = { by: 0 };
    // Every mood after every other one, cut off partway through.
    const order = moods.flatMap((a) => moods.map((b) => [a, b] as const)).flat();
    order.forEach((mood, turn) => {
      rig.setMood(mood);
      if (turn % 7 === 0) rig.poke();
      if (turn % 5 === 0) rig.nod();
      for (let i = 0; i < 40; i++) {
        rig.step(FRAME);
        const now = numbers(svg);
        now.forEach((part, p) =>
          part.forEach((value, n) => {
            expect(value).not.toBeNaN();
            const [a, b] = [earlier[p]![n], before[p]![n]];
            if (a === undefined || b === undefined) return;
            const by = Math.abs(value - 2 * b + a);
            if (by > worst.by) worst = { by, mood, part: svg.querySelectorAll("*")[p]!.outerHTML.slice(0, 120) };
          }),
        );
        earlier = before;
        before = now;
      }
    });
    expect(svg.innerHTML).not.toMatch(/NaN|undefined|Infinity/);
    // How much a part's speed can change from one frame to the next, out of a drawing 260 across.
    expect(worst.by, JSON.stringify(worst)).toBeLessThan(4.2);
  }, 30_000);

  test("comes through a frame that takes no time", () => {
    const svg = drawing();
    const rig = rigUp(svg, "hello");
    for (const seconds of [FRAME, 0, FRAME, -FRAME, FRAME]) rig.step(seconds);
    expect(svg.innerHTML).not.toMatch(/NaN|undefined|Infinity/);
  });

  test("moves the same on a slow screen as on a fast one", () => {
    const at = (rate: number) => {
      const svg = drawing();
      const rig = rigUp(svg, "hello");
      for (let i = 0; i < rate * 2; i++) rig.step(1 / rate);
      return svg
        .querySelector("path[fill^=url]")!
        .parentElement!.getAttribute("transform")!
        .match(/-?[\d.]+/g)!
        .map(Number);
    };
    const [slow, fast] = [at(30), at(240)];
    slow.forEach((value, i) => expect(Math.abs(value - fast[i]!)).toBeLessThan(0.6));
  });

  test("stands on the ground unless he's jumping", () => {
    for (const mood of moods) {
      const heights = Array.from({ length: 400 }, (_, i) => poseOf(mood, i * 0.02, [0, 0]).y ?? 0);
      expect(Math.max(...heights), mood).toBeLessThanOrEqual(0);
      expect(Math.max(...heights), mood).toBeGreaterThan(-0.01);
    }
  });

  test("dives out of sight, and comes back up to stand on the ground", () => {
    const [into, out] = (["in", "out"] as const).map((way) => Array.from({ length: 101 }, (_, i) => dive(way, i / 100)));
    expect([into![0], into![100], out![0], out![100]].map((at) => at!.depth)).toEqual([0, UNDER, UNDER, 0]);
    for (const at of [into![0], into![100], out![0], out![100]]) expect(at!.hole).toBeCloseTo(0);
    for (const way of [into!, out!]) {
      // Never cut off by the ground without a hole to go through.
      for (const { depth, hole } of way) if (depth > 0 && depth < UNDER) expect(hole).toBeGreaterThan(0.5);
      for (let i = 1; i < way.length; i++) expect(Math.abs(way[i]!.depth - way[i - 1]!.depth)).toBeLessThan(UNDER / 8);
    }
  });

  test("is only cut off at the ground while he's diving", () => {
    const svg = drawing();
    const rig = rigUp(svg, "hello");
    const cut = () => svg.querySelector("g[clip-path^='url'][clip-path$='ground)']");
    rig.dive("in");
    rig.diveTo(0.9);
    rig.step(FRAME);
    expect(cut()!.firstElementChild!.getAttribute("transform")).toBe(`translate(0 ${UNDER})`);
    rig.setMood("reading");
    rig.step(FRAME);
    expect(cut()).toBeNull();
    expect(svg.innerHTML).toContain('transform="translate(0 0)"');
  });

  test("fills his note pad a line at a time, then starts a clean page", () => {
    expect(pencil(0.6).written[0]).toBeCloseTo(0.5);
    expect(pencil(2).written).toEqual([1, expect.any(Number), 0]);
    expect(pencil(4.1).written[1]).toBe(1);
    expect(pencil(5.39).written).toEqual([0, 0, 0]);
    for (let t = 0; t < 11; t += 0.05) {
      const { x, y } = pencil(t);
      expect(Math.abs(x)).toBeLessThan(26);
      expect(y).toBeGreaterThan(-42);
      expect(y).toBeLessThan(0);
    }
  });
});
