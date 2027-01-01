"use client";

import { type RefObject, useLayoutEffect, useRef, useState } from "react";
import { locate } from "@/lib/pages";

interface Props {
  flow: RefObject<HTMLElement | null>;
  span: { start: number; end: number };
}

interface Line {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * Marks words while a finger selects them. These are boxes of their own over the text, so that they show on a highlight too. An
 * iPhone doesn't paint ::highlight on text that can't be selected (https://webkit.org/b/278455), and marking the text
 * itself would replace what the finger is on.
 */
export function Picking({ flow, span: { start, end } }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [lines, setLines] = useState<Line[]>([]);
  useLayoutEffect(() => {
    if (flow.current) setLines(linesOf(flow.current, start, end));
  }, [end, flow, start]);
  // Turns along with the text.
  useLayoutEffect(() => {
    const words = flow.current?.style;
    if (!box.current || !words) return;
    box.current.style.transition = words.transition;
    box.current.style.transform = words.transform;
  });
  return (
    <div ref={box} data-picking aria-hidden className="pointer-events-none absolute inset-0">
      {lines.map((line, i) => (
        <span key={i} className="absolute bg-leaf/30 shadow-[0_2px_0_var(--color-leaf)]" style={line} />
      ))}
    </div>
  );
}

/** Where the lines of some words are, measured from the start of the chapter's own element. */
function linesOf(flow: HTMLElement, start: number, end: number): Line[] {
  const from = locate(flow, start);
  const to = locate(flow, end - 1);
  if (!from || !to) return [];
  const edge = flow.getBoundingClientRect();
  const lines: Line[] = [];
  const walker = document.createTreeWalker(flow, NodeFilter.SHOW_TEXT);
  walker.currentNode = from.node;
  // One piece of text at a time, as a range over whole paragraphs also gives the boxes of those.
  for (let node: Node | null = from.node; node; node = node === to.node ? null : walker.nextNode()) {
    const range = document.createRange();
    range.setStart(node, node === from.node ? from.at : 0);
    range.setEnd(node, node === to.node ? to.at + 1 : (node as Text).length);
    for (const { left, top, width, height } of range.getClientRects()) {
      if (width > 0) lines.push({ left: left - edge.left, top: top - edge.top, width, height });
    }
  }
  return lines;
}
