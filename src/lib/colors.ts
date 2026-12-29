/** The highlight colours, in the order they're offered. How each one looks is in globals.css. */
export const COLORS = ["yellow", "green", "blue", "pink", "red"] as const;
export type Color = (typeof COLORS)[number];

/** For notes written without choosing one, and highlights from before there was a choice. */
export const PLAIN: Color = "green";
