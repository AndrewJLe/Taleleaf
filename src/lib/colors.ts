/** The highlight colours everyone starts with, in the order they're offered. How each looks is in globals.css. */
export const COLORS = ["yellow", "green", "blue", "pink", "red"] as const;
/** More to add. Beyond these, two of them would be hard to tell apart. */
export const MORE_COLORS = ["orange", "purple", "teal", "lime", "indigo", "brown", "gray"] as const;
export const ALL_COLORS = [...COLORS, ...MORE_COLORS] as const;
export type Color = (typeof ALL_COLORS)[number];

/** For notes written without choosing one, and highlights from before there was a choice. */
export const PLAIN: Color = "green";
