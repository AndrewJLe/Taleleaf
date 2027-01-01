import { SCALES } from "./settings";

/** What touches on the page mean, worked out from numbers alone. use-page-touch.ts follows the fingers. */

/** How far a finger moves before it's doing something, in pixels. Less than this is a tap. */
const SLACK = 8;
/** How much of the page has to be pulled across for it to turn when it's let go. */
const FAR = 0.3;
/** Pixels a millisecond. A flick this fast turns the page however short it is, and one back leaves it. */
const FAST = 0.3;
/** How far the page gives where there's nothing to turn to. */
const GIVE = 0.22;

/** Whether a finger has set off across the page, up or down it, or nowhere yet. */
export function heading(x: number, y: number): "across" | "along" | null {
  if (Math.hypot(x, y) < SLACK) return null;
  return Math.abs(x) > 1.2 * Math.abs(y) ? "across" : "along";
}

/** Which way the page turns when it's let go, having been pulled `x` pixels at a speed. 0 leaves it where it was. */
export function letGo(x: number, speed: number, width: number): 1 | -1 | 0 {
  if (x === 0) return 0;
  const by = x < 0 ? 1 : -1;
  // Towards the turn is positive, whichever way that is.
  const forward = -by * speed;
  if (forward <= -FAST) return 0;
  return forward >= FAST || Math.abs(x) >= FAR * width ? by : 0;
}

/** How far the page moves for a finger that has moved `x` pixels. */
export const pulled = (x: number, open: boolean) => (open ? x : x * GIVE);

/** The text size after two fingers have moved apart or together. */
export function pinched(size: number, ratio: number): number {
  const { least, most } = SCALES.size;
  return Math.max(least, Math.min(most, Math.round(size * ratio)));
}

interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** How close to the side of the page counts as its edge, and how far past a line's last word, in pixels. */
const BRINK = 24;
const PAST = 8;

interface Columns {
  /** The boxes of the first and last characters on screen, which can be in different columns. */
  first: Box;
  last: Box;
  /** How far apart two columns are. */
  step: number;
}

/** Which column something is in, counting from the one with the first character. That may be indented. */
const columnOf = (left: number, { first, step }: Columns) => Math.max(0, Math.floor((left - first.left + 32) / step));

/** Whether a mouse that's selecting words has gone past the last of them on screen, or the first. */
export function beyond({ x, y }: { x: number; y: number }, columns: Columns): 1 | -1 | null {
  const { first, last, step } = columns;
  // Under a left-hand page there's still the right-hand one to go to.
  const from = columnOf(last.left, columns);
  if (
    (from === 0 || x >= first.left + from * step) &&
    (y > last.bottom || (y > last.top && x > last.right + PAST))
  )
    return 1;
  if ((from === 0 || x < first.left + step) && (y < first.top || (y < first.bottom && x < first.left - PAST)))
    return -1;
  return null;
}

/**
 * Which edge of the page a mouse that's selecting words is at. Going down beside the text isn't going back a page, so
 * it matters where the selection began, if that's on screen.
 */
export function brink(
  { x, y }: { x: number; y: number },
  began: Box | null,
  area: { left: number; right: number },
  columns: Columns,
): 1 | -1 | null {
  const at = began && columnOf(began.left, columns);
  if (x >= area.right - BRINK)
    return !began || y >= began.top || at! < columnOf(columns.last.left, columns) ? 1 : null;
  if (x <= area.left + BRINK) return !began || y <= began.bottom || at! > 0 ? -1 : null;
  return null;
}

/**
 * Which page a finger that's selecting words is asking for: the next one in the bottom right corner, and the one before
 * in the top left. Anywhere else, it has only gone a little past the line that it's on.
 */
export function corner(
  point: { x: number; y: number },
  area: { left: number; right: number },
  columns: Columns,
): 1 | -1 | null {
  const { x, y } = point;
  const { first, last } = columns;
  const by = beyond(point, columns);
  const third = (last.bottom - first.top) / 3;
  const right = x > (area.left + area.right) / 2;
  if (right && (by === 1 || (x >= area.right - BRINK && y > last.bottom - third))) return 1;
  if (!right && (by === -1 || (x <= area.left + BRINK && y < first.top + third))) return -1;
  return null;
}
