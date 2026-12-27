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
  ) {
    this.length = chapterLength(chapter);
    this.count = this.length === 0 ? 1 : this.pageOf(this.length - 1) + 1;
  }

  pageOf(offset: number): number {
    const spot = this.locate(offset);
    if (!spot) return 0;
    const range = document.createRange();
    range.setStart(spot.node, spot.at);
    range.setEnd(spot.node, Math.min(spot.at + 1, spot.node.length));
    const box = range.getClientRects()[0] ?? spot.block.getClientRects()[0];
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

  private locate(offset: number): { node: Text; at: number; block: HTMLElement } | null {
    const blocks = this.flow.children;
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
}
