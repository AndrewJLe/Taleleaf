import type { Shade } from "./types";

/** Turning a colour that a reader has picked into one that words can be read on, in every reading mode. */

const DARK_INK = "#17231e";

export const css = ([h, s, l]: Shade) => `hsl(${h} ${s}% ${l}%)`;

/** How bright a colour looks, from 0 to 1, as contrast is worked out. */
export function brightness([h, s, l]: Shade): number {
  const [sat, light] = [s / 100, l / 100];
  const part = (n: number) => {
    const k = (n + h / 30) % 12;
    const c = light - sat * Math.min(light, 1 - light) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * part(0) + 0.7152 * part(8) + 0.0722 * part(4);
}

export function contrast(a: number, b: number): number {
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

const INKS: [string, number][] = [
  [DARK_INK, brightness([155, 21, 11])],
  ["#ffffff", 1],
  ["#000000", 0],
];

/** Dark or white words, whichever can be read on a colour. Black is only for the few in between. */
export function inkOn(shade: Shade): string {
  const on = brightness(shade);
  const [dark, white] = INKS as [[string, number], [string, number]];
  const best = contrast(on, dark[1]) >= contrast(on, white[1]) ? dark : white;
  return contrast(on, best[1]) >= 4.5 ? best[0] : contrast(on, 0) >= contrast(on, 1) ? "#000000" : "#ffffff";
}

export interface Painted {
  /** Behind the words. */
  mark: Shade;
  /** Under them, and around a dot. */
  line: Shade;
  ink: string;
  /** Whether it needs a line all the way round to be seen against the page. */
  ring: boolean;
}

/** How a colour looks on a light page or a dark one. The pale ones people mostly pick are turned down for the dark. */
export function paint([h, s, l]: Shade, night: boolean): Painted {
  const calm = Math.min(s, 70);
  if (!night) {
    const line: Shade = [h, calm, l > 50 ? Math.max(26, l - 48) : Math.min(80, l + 34)];
    const mark: Shade = [h, s, l];
    return { mark, line, ink: inkOn(mark), ring: l > 94 };
  }
  // White stays white, or it would look the same as any grey.
  const mark: Shade = l > 94 ? [h, s, 88] : l > 45 ? [h, Math.min(s, 48), 25] : [h, s, Math.max(5, l - 9)];
  return { mark, line: [h, calm, 70], ink: inkOn(mark), ring: l <= 45 };
}
