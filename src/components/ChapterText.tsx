import { memo } from "react";
import { type Color, PLAIN } from "@/lib/colors";
import { blockStarts, noteAt } from "@/lib/text";
import type { Block, Chapter } from "@/lib/types";

export interface Highlight {
  /** The note it belongs to. */
  id: string;
  start: number;
  end: number;
  color?: Color;
}

/** Part of a chapter. */
interface Span {
  start: number;
  end: number;
}

interface Props {
  chapter: Chapter;
  /** Highlights in this chapter. */
  notes: Highlight[];
  /** Words that light up for a moment, after jumping to them. */
  flash?: Span | null;
  /** Words to point out while something they back up is being looked at. */
  traced?: Span | null;
}

/** One chapter as blocks marked with their offsets, so any character can be found again. */
export const ChapterText = memo(function ChapterText({ chapter, notes, flash = null, traced = null }: Props) {
  const starts = blockStarts(chapter.blocks);
  return chapter.blocks.map((block, i) => {
    const start = starts[i]!;
    const inside = notes.filter((n) => n.start < start + block.text.length && n.end > start);
    const here = (span: Span | null) =>
      span && span.start < start + block.text.length && span.end > start ? span : null;
    const text = <Styled block={block} start={start} notes={inside} flash={here(flash)} traced={here(traced)} />;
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
  flash,
  traced,
}: {
  block: Block;
  start: number;
  notes: Highlight[];
  flash: Span | null;
  traced: Span | null;
}) {
  if (block.marks.length === 0 && notes.length === 0 && !flash && !traced) return block.text;
  /** The part of something that's in this block. */
  const part = ({ start: from, end: to }: Span) => ({
    start: Math.max(0, from - start),
    end: Math.min(block.text.length, to - start),
  });
  const trace = traced && part(traced);
  const lit = flash && part(flash);
  const spans = notes.map(part);
  const edges = [
    ...new Set([
      0,
      block.text.length,
      ...[...block.marks, ...spans, trace, lit].flatMap((s) => (s ? [s.start, s.end] : [])),
    ]),
  ].sort((a, b) => a - b);

  return edges.slice(0, -1).map((from, i) => {
    const to = edges[i + 1]!;
    const has = (kind: "em" | "strong") => block.marks.some((m) => m.kind === kind && m.start <= from && m.end >= to);
    const covers = (s: Span | null) => s !== null && s.start <= from && s.end >= to;
    const mark = noteAt(notes, start + from);
    const text = block.text.slice(from, to);
    let piece = has("em") ? <em>{text}</em> : <>{text}</>;
    if (has("strong")) piece = <strong>{piece}</strong>;
    if (covers(trace)) piece = <span className="traced">{piece}</span>;
    if (covers(lit)) piece = <span className="flash">{piece}</span>;
    if (!mark) return <span key={from}>{piece}</span>;
    return (
      <mark
        key={from}
        data-id={mark.id}
        data-color={mark.color ?? PLAIN}
        className="marked cursor-pointer box-decoration-clone py-[0.12em]"
      >
        {piece}
      </mark>
    );
  });
}
