import { readFile } from "node:fs/promises";
import { expect, it } from "vitest";
import { DEFAULTS, MODES, parseSettings } from "@/lib/settings";

it("keeps valid settings and replaces anything else with the default", () => {
  expect(parseSettings('{"mode":"dark","textSize":4,"numbers":"words","leaves":false,"leafMotion":false}')).toEqual({
    mode: "dark",
    textSize: 4,
    numbers: "words",
    leaves: false,
    leafMotion: false,
  });
  expect(parseSettings('{"mode":"neon","textSize":99,"numbers":"tally","leaves":"yes","leafMotion":1}')).toEqual(
    DEFAULTS,
  );
  expect(parseSettings('{"textSize":0}')).toEqual({ ...DEFAULTS, textSize: 0 });
  for (const bad of [null, "", "null", "{oops", "[]"]) expect(parseSettings(bad)).toEqual(DEFAULTS);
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
    check("on-leaf", "leaf", 4.5);
    check("on-leaf", "leaf-strong", 4.5);
  }
  expect(faint).toEqual([]);
});
