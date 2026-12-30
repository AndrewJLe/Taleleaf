import type { LeafShape, Shade } from "./types";

/** Leaves a reader can pick, drawn in a square of 100. The first two are only corners, so they've no outline here. */
export const OUTLINES: Partial<
  Record<LeafShape, { path: string; /** Where the letters go, from the top. */ middle: number }>
> = {
  beech: { path: "M50 2C74 14 95 36 95 58C95 80 77 95 54 95L50 99L46 95C23 95 5 80 5 58C5 36 26 14 50 2Z", middle: 57 },
  linden: { path: "M50 14C58 0 97 0 97 38C97 68 70 84 50 99C30 84 3 68 3 38C3 0 42 0 50 14Z", middle: 43 },
  oak: {
    path: "M50 2C62 2 67 9 66 17C76 12 88 19 85 31C97 31 102 47 91 54C99 62 92 77 79 75C78 86 64 90 54 86L52 99H48L46 86C36 90 22 86 21 75C8 77 1 62 9 54C-2 47 3 31 15 31C12 19 24 12 34 17C33 9 38 2 50 2Z",
    middle: 49,
  },
  maple: {
    path: "M50 1L60 17L74 11L73 27L97 27L90 42L99 52L83 62L85 74L66 73L53 80L52 99H48L47 80L34 73L15 74L17 62L1 52L10 42L3 27L27 27L26 11L40 17Z",
    middle: 48,
  },
  ginkgo: {
    path: "M48 99C48 84 38 74 14 64C1 58 0 40 8 26C17 10 36 2 46 6L50 18L54 6C64 2 83 10 92 26C100 40 99 58 86 64C62 74 52 84 52 99Z",
    middle: 42,
  },
  clover: {
    path: "M50 14C58 -2 90 0 92 24C93 34 88 42 80 47C96 48 102 64 95 76C88 88 68 90 56 78C54 84 55 92 58 98H50C48 92 47 84 46 78C34 90 12 88 5 76C-2 64 4 48 20 47C12 42 7 34 8 24C10 0 42 -2 50 14Z",
    middle: 49,
  },
};

export const LEAF_NAMES: Record<LeafShape, string> = {
  leaf: "Leaf",
  pin: "Pin",
  beech: "Beech",
  linden: "Linden",
  oak: "Oak",
  maple: "Maple",
  ginkgo: "Ginkgo",
  clover: "Clover",
};

/** A few to start from. The wheel has the rest. */
export const LEAF_COLORS: [name: string, shade: Shade][] = [
  ["Forest", [155, 45, 24]],
  ["Moss", [85, 34, 52]],
  ["Gold", [43, 84, 60]],
  ["Rust", [18, 66, 47]],
  ["Berry", [342, 48, 38]],
  ["Lilac", [275, 38, 70]],
  ["Lake", [203, 52, 44]],
];
