/** Fitting notes in beside the lines they're about. */

const GAP = 10;

interface Box {
  /** Level with its words. */
  top: number;
  height: number;
}

/**
 * How far down each one goes: level with its words, or below the one before if they'd overlap. With a limit, those
 * that would go past it move up as far as they need to.
 */
export function stack(boxes: Box[], limit = Infinity): number[] {
  const tops: number[] = [];
  let free = 0;
  for (const { top, height } of boxes) {
    tops.push(Math.max(top, free));
    free = tops.at(-1)! + height + GAP;
  }
  let end = limit;
  for (let i = boxes.length - 1; i >= 0 && tops[i]! + boxes[i]!.height > end; i--) {
    tops[i] = end - boxes[i]!.height;
    end = tops[i]! - GAP;
  }
  return tops;
}

/** Which ones to show in full when there isn't room for all of them. The first come first. */
export function whichFit(heights: number[], small: number, limit: number): boolean[] {
  const full = heights.map(() => true);
  const total = () => full.reduce((sum, on, i) => sum + (on ? heights[i]! : Math.min(small, heights[i]!)) + GAP, -GAP);
  for (let i = heights.length - 1; i >= 0 && total() > limit; i--) full[i] = false;
  return full;
}
