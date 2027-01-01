import { readFile } from "node:fs/promises";
import { expect, it } from "vitest";
import { ALL_COLORS } from "@/lib/colors";
import { DEFAULTS, modeFor, MODES, parseSettings, pickMode, type Settings } from "@/lib/settings";

it("keeps valid settings and replaces anything else with the default", () => {
  const all: Settings = {
    mode: "dark",
    matchDevice: true,
    font: "atkinson",
    size: 31,
    align: "justify",
    lineSpacing: 2,
    paragraphSpacing: 0,
    wordSpacing: 0.3,
    letterSpacing: 0.05,
    width: 800,
    layout: "scroll",
    twoPages: true,
    turnMotion: false,
    chapterPause: false,
    focus: true,
    phoneFocus: false,
    numbers: "words",
    theme: "village",
    themeMotion: false,
    peopleOrder: "az",
    placeOrder: "recent",
    noteOrder: "mine",
    bookOrder: "title",
    linkNotes: false,
    linkChapters: true,
    knownOpen: true,
    linksAsWeb: true,
    bookView: "cards",
    bookGroup: "tag",
    paper: "dots",
    noteFont: "hand",
    noteSize: "large",
    showPassages: false,
    showTags: false,
    showPlaces: false,
    spring: "menus",
    springSide: "right",
  };
  expect(parseSettings(JSON.stringify(all))).toEqual(all);
  const wrong = Object.fromEntries(Object.keys(DEFAULTS).map((key) => [key, "neon"]));
  expect(parseSettings(JSON.stringify(wrong))).toEqual(DEFAULTS);
  expect(parseSettings('{"size":99,"lineSpacing":0,"letterSpacing":-1,"leaves":1}')).toEqual(DEFAULTS);
  for (const bad of [null, "", "null", "{oops", "[]"]) expect(parseSettings(bad)).toEqual(DEFAULTS);
});

it("hides the bars on a phone, even for someone whose settings were saved before it could", () => {
  const { focus, phoneFocus } = parseSettings('{"focus":false,"size":22}');
  expect([focus, phoneFocus]).toEqual([false, true]);
});

it("understands leaves turned off before there were themes", () => {
  expect(parseSettings('{"leaves":false}').theme).toBe("plain");
  expect(parseSettings('{"leaves":true}').theme).toBe("leaves");
  expect(parseSettings('{"leaves":false,"theme":"village"}').theme).toBe("village");
  expect(parseSettings('{"leafMotion":false}').themeMotion).toBe(false);
  expect(parseSettings('{"leafMotion":false,"themeMotion":true}').themeMotion).toBe(true);
});

it("goes dark with the device, until a mode is picked that goes against it", () => {
  const match = { mode: "sunset", matchDevice: true } as const;
  expect(modeFor(match, true)).toBe("dark");
  expect(modeFor(match, false)).toBe("sunset");
  expect(modeFor({ ...match, mode: "dark" }, false)).toBe("light");
  expect(modeFor({ ...match, matchDevice: false }, true)).toBe("sunset");
  expect(pickMode(match, "yellow", false)).toEqual({ mode: "yellow", matchDevice: true });
  expect(pickMode(match, "yellow", true)).toEqual({ mode: "yellow", matchDevice: false });
  expect(pickMode(match, "dark", false)).toEqual({ mode: "dark", matchDevice: false });
});

it("understands text sizes saved as steps", () => {
  expect(parseSettings('{"textSize":0}').size).toBe(16);
  expect(parseSettings('{"textSize":5}').size).toBe(29);
  expect(parseSettings('{"textSize":5,"size":18}').size).toBe(18);
  expect(parseSettings('{"textSize":9}').size).toBe(DEFAULTS.size);
});

/** WCAG contrast between two hex colours. */
function contrast(a: string, b: string) {
  const light = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    }) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [light(a), light(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

it("keeps text readable in every mode", async () => {
  const css = await readFile("src/app/globals.css", "utf8");
  const colours = (block: string) =>
    Object.fromEntries([...block.matchAll(/--color-([\w-]+):\s*(#[0-9a-f]{6})/g)].map((m) => [m[1]!, m[2]!]));
  const theme = css.indexOf("@theme");
  const base = colours(css.slice(theme, css.indexOf("}", theme)));

  const faint: string[] = [];
  for (const mode of MODES) {
    const start = css.indexOf(`[data-mode="${mode}"]`);
    const c = { ...base, ...colours(css.slice(start, css.indexOf("}", start))) } as Record<string, string>;
    const check = (text: string, on: string, least: number) => {
      const ratio = contrast(c[text]!, c[on]!);
      if (ratio < least) faint.push(`${mode}: ${text} on ${on} is ${ratio.toFixed(2)}`);
    };
    for (const on of ["shell", "page", "panel"]) {
      check("ink", on, 7);
      check("muted", on, 4.5);
      check("leaf", on, 4.5);
      check("edge", on, on === "shell" ? 2.3 : 2.7);
    }
    check("danger", "panel", 4.5);
    check("ink", "notice", 7);
    check("ink", "note", 7);
    // Highlights: the words on each colour, and the line and dot that tell the colours apart.
    const block = css.slice(start, css.indexOf("}", start)) + css.slice(css.indexOf(":root,"));
    for (const color of ALL_COLORS) {
      const find = (name: string) => block.match(new RegExp(`--${name}: (#[0-9a-f]{6})`))![1]!;
      const [back, line] = [find(color), find(`${color}-line`)];
      if (contrast(c.ink!, back) < 7) faint.push(`${mode}: ink on ${color}`);
      for (const on of ["page", "panel"]) {
        if (contrast(line, c[on]!) < 3) faint.push(`${mode}: the line under ${color} on ${on}`);
      }
    }
    check("on-leaf", "leaf", 4.5);
    check("on-leaf", "leaf-strong", 4.5);
  }
  expect(faint).toEqual([]);
});
