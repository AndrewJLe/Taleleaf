import { chapterLength } from "./text";
import type { Chapter } from "./types";

/**
 * The browser lays a chapter out in columns, one column per page. These helpers
 * turn a character offset into a page number and back, by asking the browser
 * where that character ended up.
 */
export class Pages {
  readonly count: number;
  private readonly length: number;

  constructor(
    private readonly flow: HTMLElement,
    private readonly step: number,
    readonly chapter: Chapter,
    /** Whether startPageAt has moved the text. */
    readonly shifted = false,
  ) {
    this.length = chapterLength(chapter);
    this.count = this.length === 0 ? 1 : this.pageOf(this.length - 1) + 1;
  }

  pageOf(offset: number): number {
    const box = boxAt(this.flow, offset);
    if (!box) return 0;
    const left = box.left - this.flow.getBoundingClientRect().left;
    return Math.max(0, Math.floor((left + 1) / this.step));
  }

  /** The first character on a page. */
  startOf(page: number): number {
    let low = 0;
    let high = Math.max(0, this.length - 1);
    while (low < high) {
      const middle = (low + high) >> 1;
      if (this.pageOf(middle) >= page) high = middle;
      else low = middle + 1;
    }
    return low;
  }

  /** Just past the last character on a page. */
  endOf(page: number): number {
    const next = this.startOf(page + 1);
    return this.pageOf(next) > page ? next : this.length;
  }
}

/**
 * Shifts a chapter's text down so that a page begins with the line holding a character. The space this
 * leaves is before the chapter's first line. Leaving out the character puts the text back.
 *
 * Text can't be told where to break without also leaving a gap there, and how far it has to move
 * depends on how each earlier page breaks, so this closes in on it.
 */
export function startPageAt(flow: HTMLElement, step: number, offset?: number): boolean {
  const first = flow.firstElementChild as HTMLElement | null;
  if (first) first.style.paddingTop = "";
  for (const block of flow.querySelectorAll<HTMLElement>("[data-spaced]")) {
    block.style.paddingTop = "";
    delete block.dataset.spaced;
  }
  flow.style.removeProperty("--together");
  const spot = offset ? locate(flow, offset) : null;
  if (!first || !spot) return false;
  const line = parseFloat(getComputedStyle(spot.block).lineHeight);
  const down = () => {
    const box = boxAt(flow, offset!)!;
    return { top: box.top - flow.getBoundingClientRect().top, lead: Math.max(0, (line - box.height) / 2) };
  };
  if (down().top < line * 0.9) return false;

  // Paragraphs normally keep two lines together at a page break. That can make a line impossible to start
  // a page with, so pages lined up like this may break anywhere.
  flow.style.setProperty("--together", "1");
  const height = flow.clientHeight;
  let shift = 0;
  let best = { top: Infinity, shift: 0 };
  /** The shift that got the line nearest the end of the page before. */
  let short = { top: 0, shift: 0 };
  for (let i = 0; i < 12; i++) {
    const { top, lead } = down();
    if (top < best.top) best = { top, shift };
    if (i > 0 && top > short.top) short = { top, shift };
    if (top < line * 0.9) break;
    // Leaves part of a line's room at the end of the page before: enough for nothing to be a tight fit there,
    // and too little for this line.
    shift += (top > height / 2 || i === 0 ? height : 0) - top + lead - 0.4 * line;
    shift = ((shift % height) + height) % height;
    first.style.paddingTop = `${shift}px`;
  }
  // Each page break before it takes up some of the shift, so a few lines can't be reached that way. For those,
  // the last bit of space goes between two paragraphs on the page before.
  if (best.top >= line * 0.9 && short.top > height / 2) {
    first.style.paddingTop = `${short.shift}px`;
    const page = boxAt(flow, offset!)!.left;
    const edge = flow.getBoundingClientRect().left;
    const column = (left: number) => Math.floor((left - edge + 1) / step);
    const block = [...flow.children].findLast((el): el is HTMLElement => {
      const start = Number((el as HTMLElement).dataset.start);
      const box = start < offset! && el !== first && boxAt(flow, start);
      return !!box && column(box.left) === column(page) && box.top < boxAt(flow, offset!)!.top;
    });
    if (block) {
      const { top, lead } = down();
      block.dataset.spaced = "";
      block.style.paddingTop = `${height - top + lead - 0.4 * line}px`;
      if (down().top < line * 0.9) return true;
      block.style.paddingTop = "";
      delete block.dataset.spaced;
    }
  }
  first.style.paddingTop = `${best.shift}px`;
  return best.shift > 0;
}

/** Where a character ended up on the screen. `flow` holds a chapter's blocks, from ChapterText. */
export function boxAt(flow: HTMLElement, offset: number): DOMRect | null {
  const spot = locate(flow, offset);
  if (!spot) return null;
  const range = document.createRange();
  range.setStart(spot.node, spot.at);
  range.setEnd(spot.node, Math.min(spot.at + 1, spot.node.length));
  return range.getClientRects()[0] ?? spot.block.getClientRects()[0] ?? null;
}

/** The text a character is in. */
export function locate(flow: HTMLElement, offset: number): { node: Text; at: number; block: HTMLElement } | null {
  const blocks = flow.children;
  let low = 0;
  let high = blocks.length - 1;
  while (low < high) {
    const middle = (low + high + 1) >> 1;
    if (Number((blocks[middle] as HTMLElement).dataset.start) <= offset) low = middle;
    else high = middle - 1;
  }
  const block = blocks[low] as HTMLElement | undefined;
  if (!block) return null;

  let left = Math.max(0, offset - Number(block.dataset.start));
  let last: Text | null = null;
  const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    last = walker.currentNode as Text;
    if (left < last.length) return { node: last, at: left, block };
    left -= last.length;
  }
  // The line break between two blocks belongs to the end of the first.
  return last && { node: last, at: Math.max(0, last.length - 1), block };
}
