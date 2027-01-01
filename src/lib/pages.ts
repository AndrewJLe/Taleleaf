import { chapterLength } from "./text";
import type { Chapter } from "./types";

/** The space between two pages, in pixels. */
export const GAP = 64;
/** The line down the middle of two. */
export const FOLD = "1px solid var(--color-line)";
/** What to leave on each side of two pages, on top of the padding: enough for Spring to sit beside them. */
const MARGIN = 104;
/** The narrowest that one of two pages may be, in widths of the text size. That's about 42 characters. */
const LEAST = 21;

/** How much is shown at once. */
export interface Spread {
  /** How many pages are side by side. */
  across: 1 | 2;
  /** How wide each one is, in pixels. */
  column: number;
  /** And all of it. */
  width: number;
}

/** Fits one or two pages into `room` pixels. `width` is the widest a page may be. */
export function spreadOf(room: number, width: number, textSize: number, two: boolean): Spread {
  const least = Math.min(width, textSize * LEAST);
  if (two && (room - GAP) / 2 >= least) {
    const column = Math.floor(Math.min(width, Math.max(least, (room - GAP) / 2 - MARGIN)));
    return { across: 2, column, width: 2 * column + GAP };
  }
  const column = Math.min(width, room);
  return { across: 1, column, width: column };
}

/**
 * The browser lays a chapter out in columns, one column per page. These helpers
 * turn a character offset into a page number and back, by asking the browser
 * where that character ended up.
 *
 * With two pages side by side, both count as one here, as they're shown and turned together. Only `numberOf`,
 * `total` and `label` tell them apart, for the numbers that readers see.
 */
export class Pages {
  readonly count: number;
  /** How many pages there are, counting two side by side as two. */
  readonly total: number;
  private readonly length: number;

  constructor(
    private readonly flow: HTMLElement,
    /** How far apart two turns of the page are, in pixels. */
    private readonly step: number,
    readonly chapter: Chapter,
    /** Whether startPageAt has moved the text. */
    readonly shifted = false,
    private readonly across: 1 | 2 = 1,
    /** How many pages are left empty before the first, so that another one can be on the left. */
    readonly lead: 0 | 1 = 0,
  ) {
    this.length = chapterLength(chapter);
    this.total = this.length === 0 ? 1 : this.numberOf(this.length - 1);
    this.count = this.length === 0 ? 1 : this.pageOf(this.length - 1) + 1;
  }

  pageOf(offset: number): number {
    return Math.floor((this.numberOf(offset) - 1 + this.lead) / this.across);
  }

  /** The number of the page a character is on, counting from 1. */
  numberOf(offset: number): number {
    return columnOf(this.flow, this.step / this.across, offset) + 1;
  }

  /** What to call what's on screen: "Page 3", or "Pages 3–4". */
  label(page: number): string {
    const first = Math.max(1, page * this.across - this.lead + 1);
    const last = Math.min(this.total, (page + 1) * this.across - this.lead);
    return last > first ? `Pages ${first}–${last}` : `Page ${first}`;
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

/** Which column a character is in, counting from 0. */
export function columnOf(flow: HTMLElement, step: number, offset: number): number {
  const box = boxAt(flow, offset);
  if (!box) return 0;
  return Math.max(0, Math.floor((box.left - flow.getBoundingClientRect().left + 1) / step));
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
