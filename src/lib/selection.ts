import { boxAt } from "./pages";
import { chapterText, trimSpan, wholeWords } from "./text";
import type { Chapter } from "./types";

export interface Passage {
  start: number;
  end: number;
  quote: string;
}

/** A passage, and the chapter it's in. */
export type PlacedPassage = Passage & { chapter: number };

/** Turns the browser's text selection into offsets, kept within `from` and `to`. */
export function selectedPassage(
  selection: Selection | null,
  flow: HTMLElement,
  chapter: Chapter,
  from: number,
  to: number,
): Passage | null {
  if (!selection?.anchorNode || selection.isCollapsed) return null;
  // Dragging back from the next chapter starts outside this one, but still in the book.
  const { anchorNode } = selection;
  const origin = anchorNode instanceof Element ? anchorNode : anchorNode.parentElement;
  if (!flow.contains(anchorNode) && !origin?.closest("[data-chapter]")) return null;
  const range = selection.getRangeAt(0);
  const text = chapterText(chapter);
  const start = Math.max(from, offsetAt(flow, range.startContainer, range.startOffset));
  const end = Math.min(to, offsetAt(flow, range.endContainer, range.endOffset));
  const picked = trimSpan(text, start, end);
  if (!picked) return null;
  const span = wholeWords(text, picked.start, picked.end);
  return { ...span, quote: text.slice(span.start, span.end) };
}

/**
 * How much of a chapter a selection can take in: what's on screen, and back to where it began if pages were turned to
 * carry it on. Past the edge of the page, the browser selects words nobody can see.
 */
export function within(from: number, to: number, began: number | null): [number, number] {
  return began === null ? [from, to] : [Math.min(from, began), Math.max(to, began)];
}

/** The chapter offset at a point in the page. Points outside the text count as its start or end. */
export function offsetAt(flow: HTMLElement, node: Node, at: number): number {
  const el = node instanceof Element ? node : node.parentElement;
  const block = el?.closest<HTMLElement>("[data-start]");
  if (block && flow.contains(block)) {
    const before = document.createRange();
    before.selectNodeContents(block);
    before.setEnd(node, at);
    return Number(block.dataset.start) + before.toString().length;
  }
  if (node === flow) {
    const next = flow.children[at] as HTMLElement | undefined;
    return next ? Number(next.dataset.start) : Infinity;
  }
  return flow.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING ? Infinity : 0;
}

/**
 * The character nearest to a point on the screen, from `from` up to `to`. Worked out from where the characters are, as
 * browsers won't say for text that can't be selected. `step` is how far apart two columns are, if there are any.
 */
export function charNear(flow: HTMLElement, x: number, y: number, from: number, to: number, step = Infinity): number {
  const edge = flow.getBoundingClientRect().left;
  // The space beside a column belongs to it.
  const column = Math.floor((x - edge + 32) / step);
  const columnOf = (box: DOMRect) => Math.floor((box.left - edge + 1) / step);
  /** Whether a character comes after the point, in the order they're read. */
  const after = (box: DOMRect) => {
    if (columnOf(box) !== column) return columnOf(box) > column;
    return box.bottom > y && (box.top > y || box.right > x);
  };
  let low = from;
  let high = Math.max(from, to - 1);
  const last = high;
  while (low < high) {
    const middle = (low + high) >> 1;
    const box = boxAt(flow, middle);
    if (box && after(box)) high = middle;
    else low = middle + 1;
  }
  const box = boxAt(flow, low);
  if (!box || low === from || (low === last && !after(box))) return low;
  // Past the end of a line, or between two of them, it's the line above, unless the one below is closer.
  if (columnOf(box) === column && box.top <= y) return low;
  const before = boxAt(flow, low - 1);
  return columnOf(box) === column && before && columnOf(before) === column && y - before.bottom > box.top - y
    ? lineAt(flow, x, box, low, last)
    : low - 1;
}

/** The character of the line that starts at `low` that's nearest to being at `x`. */
function lineAt(flow: HTMLElement, x: number, line: DOMRect, low: number, last: number): number {
  let at = low;
  while (at < last) {
    const box = boxAt(flow, at);
    const next = boxAt(flow, at + 1);
    if (!box || box.right > x || !next || next.top > line.bottom || next.left < box.left) break;
    at++;
  }
  return at;
}
