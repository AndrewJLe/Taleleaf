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
