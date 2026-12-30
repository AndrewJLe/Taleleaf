import type { Shade } from "./types";

/** The highlight colours everyone starts with, in the order they're offered. How each looks is in globals.css. */
export const COLORS = ["yellow", "green", "blue", "pink", "red"] as const;
/** More to add. Beyond these, two of them would be hard to tell apart. */
export const MORE_COLORS = ["orange", "purple", "teal", "lime", "indigo", "brown", "gray"] as const;
export const ALL_COLORS = [...COLORS, ...MORE_COLORS] as const;
/** The id of a highlight colour: one of those above, or one from a theme. See themes.ts. */
export type Color = string;

/** For notes written without choosing one, and highlights from before there was a choice. */
export const PLAIN: Color = "green";

/** What the older colours look like, for making a theme that starts from them. */
export const OLD_SHADES: Record<string, Shade> = {
  yellow: [48, 93, 79],
  green: [152, 39, 82],
  blue: [209, 76, 87],
  pink: [328, 75, 89],
  red: [10, 89, 85],
  orange: [31, 100, 85],
  purple: [276, 73, 90],
  teal: [178, 53, 81],
  lime: [75, 70, 79],
  indigo: [237, 82, 91],
  brown: [32, 45, 82],
  gray: [150, 7, 88],
};
