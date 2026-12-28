import type { Mode } from "@/lib/settings";
import { smooth } from "./maths";

export type Rgb = [number, number, number];

export interface Look {
  /** How far across the page it rests, and how far down the drawing. */
  x: number;
  y: number;
  size: number;
  rgb: Rgb;
  glow: Rgb;
  strength: number;
  spread: number;
}

/** The sun in each mode, and the moon. */
export const SUNS: Record<Mode, Look> = {
  light: { x: 0.13, y: 188, size: 78, rgb: [255, 253, 244], glow: [255, 250, 228], strength: 0.8, spread: 1.15 },
  yellow: { x: 0.13, y: 268, size: 86, rgb: [255, 254, 246], glow: [255, 251, 228], strength: 0.95, spread: 1.2 },
  sunset: { x: 0.13, y: 412, size: 100, rgb: [255, 243, 214], glow: [255, 228, 176], strength: 0.9, spread: 1.2 },
  dark: { x: 0.13, y: 156, size: 62, rgb: [246, 241, 220], glow: [246, 241, 220], strength: 0.25, spread: 1.1 },
};

/** Just behind the hills, in the drawing's units. */
export const HORIZON = 545;

/** The page widths at which the words leave the sun less room. */
export const LAYOUTS = { phone: 640, tablet: 900 };

/**
 * Where the sun rests for a page this wide, and how much smaller it is there. `down` is how far down the
 * sky from the top of the page to the horizon. At sunset it's `units` down the drawing instead, as it
 * sits half behind a hill. On a phone it keeps to the gaps above and below the words, `px` from the top.
 */
export function resting(mode: Mode, width: number): { x: number; scale: number } & Place {
  const { x, y } = SUNS[mode];
  if (width < LAYOUTS.phone) {
    if (mode === "sunset") return { x, scale: 0.8, units: y };
    return mode === "yellow" ? { x, scale: 0.7, px: 476 } : { x: 0.86, scale: 0.7, px: 98 };
  }
  const place = mode === "sunset" ? { units: y } : { down: y / HORIZON };
  return width < LAYOUTS.tablet ? { x: 0.075, scale: 0.75, ...place } : { x, scale: 1, ...place };
}
type Place = { units: number } | { down: number } | { px: number };

/** How far the glow reaches from the middle, in sizes of the sun. */
export const reach = (look: Look) => 0.5 + look.spread * 1.7;

/** The glow as a gradient. A shadow would do, but shows faint square edges when it's this large. */
export function glow(look: Look, rgb: number[] = look.glow) {
  const edge = 0.5 + look.spread * 0.5;
  const stops = Array.from({ length: 15 }, (_, i) => {
    const t = i / 14;
    const fall = 1 / (1 + Math.exp((t * reach(look) - edge) / (look.spread * 0.27)));
    const alpha = look.strength * fall * (1 - smooth((t - 0.8) / 0.2));
    return `rgb(${rgb.join(" ")} / ${alpha.toFixed(4)}) ${(t * 100).toFixed(1)}%`;
  });
  return `radial-gradient(closest-side, ${stops.join(", ")})`;
}
