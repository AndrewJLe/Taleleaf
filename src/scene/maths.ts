export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (v: number, least = 0, most = 1) => Math.min(most, Math.max(least, v));

/** 0 to 1, easing in and out. */
export function smooth(t: number) {
  t = clamp(t);
  return t * t * (3 - 2 * t);
}

/** Like smooth, but gentler still at both ends, so a long fade never seems to start or stop. */
export function gentle(t: number) {
  t = clamp(t);
  return t * t * t * (t * (t * 6 - 15) + 10);
}

/** A point along a curve from the first value to the last, pulled towards the two between. */
export function cubic([a, b, c, d]: [number, number, number, number], t: number) {
  const s = 1 - t;
  return s * s * s * a + 3 * s * s * t * b + 3 * s * t * t * c + t * t * t * d;
}

/** Red, green, blue and how solid it is, from "#rrggbb" or "rgba(…)". */
function parts(colour: string): [number, number, number, number] {
  const v = colour.startsWith("#")
    ? [1, 3, 5].map((i) => parseInt(colour.slice(i, i + 2), 16))
    : colour
        .slice(colour.indexOf("(") + 1, -1)
        .split(",")
        .map(Number);
  return [v[0]!, v[1]!, v[2]!, v[3] ?? 1];
}

/** Part way from one colour to another. See-through colours count for less, so mixing them doesn't flash. */
export function blend(from: string, to: string, t: number) {
  if (t <= 0 || from === to) return from;
  if (t >= 1) return to;
  const a = parts(from);
  const b = parts(to);
  const solid = lerp(a[3], b[3], t);
  const mixed = [0, 1, 2].map((i) => (solid ? (lerp(a[i]! * a[3], b[i]! * b[3], t) / solid).toFixed(1) : 0));
  return `rgba(${mixed.join(",")},${solid.toFixed(3)})`;
}
