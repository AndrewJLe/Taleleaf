import { memo } from "react";
import { blockStarts } from "@/lib/text";
import type { Block, Chapter } from "@/lib/types";

export interface Highlight {
  /** The note it belongs to. */
  id: string;
  start: number;
  end: number;
}

interface Props {
  chapter: Chapter;
  /** Highlights in this chapter. */
  notes: Highlight[];
  /** A highlight to point out, after jumping to it. */
  activeId: string | null;
  /** Words to point out while something they back up is being looked at. */
  traced?: { start: number; end: number } | null;
}

/** One chapter as blocks marked with their offsets, so any character can be found again. */
export const ChapterText = memo(function ChapterText({ chapter, notes, activeId, traced = null }: Props) {
  const starts = blockStarts(chapter.blocks);
  return chapter.blocks.map((block, i) => {
    const start = starts[i]!;
    const inside = notes.filter((n) => n.start < start + block.text.length && n.end > start);
    const trace = traced && traced.start < start + block.text.length && traced.end > start ? traced : null;
    const text = <Styled block={block} start={start} notes={inside} activeId={activeId} traced={trace} />;
    return block.kind === "heading" ? (
      <h2
        key={i}
        data-start={start}
        className="mb-[0.6em] break-after-avoid text-[1.35em] leading-tight font-semibold whitespace-pre-line"
      >
        {text}
      </h2>
    ) : (
      <p
        key={i}
        data-start={start}
        className="mb-(--paragraph-gap) whitespace-pre-line [orphans:var(--together,2)] [widows:var(--together,2)]"
      >
        {text}
      </p>
    );
  });
});

/** Cuts a block wherever styling or a highlight begins or ends, and styles each piece. */
function Styled({
  block,
  start,
  notes,
  activeId,
  traced,
}: {
  block: Block;
  start: number;
  notes: Highlight[];
  activeId: string | null;
  traced: { start: number; end: number } | null;
}) {
  if (block.marks.length === 0 && notes.length === 0 && !traced) return block.text;
  const trace = traced && [Math.max(0, traced.start - start), Math.min(block.text.length, traced.end - start)];
  const spans = notes.map((n) => ({
    id: n.id,
    start: Math.max(0, n.start - start),
    end: Math.min(block.text.length, n.end - start),
  }));
  const edges = [
    ...new Set([
      0,
      block.text.length,
      ...[...block.marks, ...spans].flatMap((s) => [s.start, s.end]),
      ...(trace ?? []),
    ]),
  ].sort((a, b) => a - b);

  return edges.slice(0, -1).map((from, i) => {
    const to = edges[i + 1]!;
    const has = (kind: "em" | "strong") => block.marks.some((m) => m.kind === kind && m.start <= from && m.end >= to);
    const over = spans.filter((s) => s.start <= from && s.end >= to);
    const text = block.text.slice(from, to);
    let piece = has("em") ? <em>{text}</em> : <>{text}</>;
    if (has("strong")) piece = <strong>{piece}</strong>;
    if (trace && trace[0]! <= from && trace[1]! >= to) piece = <span className="traced">{piece}</span>;
    if (over.length === 0) return <span key={from}>{piece}</span>;
    const active = over.some((s) => s.id === activeId);
    return (
      <mark
        key={from}
        className={`cursor-pointer bg-note text-inherit ${active ? "underline decoration-leaf decoration-3 underline-offset-4" : ""}`}
      >
        {piece}
      </mark>
    );
  });
}
