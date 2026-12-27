import { memo } from "react";
import { blockStarts } from "@/lib/text";
import type { Block, Chapter } from "@/lib/types";

/** One chapter as blocks marked with their offsets, so any character can be found again. */
export const ChapterText = memo(function ChapterText({ chapter }: { chapter: Chapter }) {
  const starts = blockStarts(chapter.blocks);
  return chapter.blocks.map((block, i) =>
    block.kind === "heading" ? (
      <h2
        key={i}
        data-start={starts[i]}
        className="mb-[0.6em] break-after-avoid text-[1.35em] leading-tight font-semibold whitespace-pre-line"
      >
        <Styled block={block} />
      </h2>
    ) : (
      <p key={i} data-start={starts[i]} className="mb-[0.9em] whitespace-pre-line [orphans:2] [widows:2]">
        <Styled block={block} />
      </p>
    ),
  );
});

function Styled({ block }: { block: Block }) {
  if (block.marks.length === 0) return block.text;
  const edges = [...new Set([0, block.text.length, ...block.marks.flatMap((m) => [m.start, m.end])])].sort((a, b) => a - b);
  return edges.slice(0, -1).map((start, i) => {
    const end = edges[i + 1]!;
    const has = (kind: "em" | "strong") => block.marks.some((m) => m.kind === kind && m.start <= start && m.end >= end);
    const text = block.text.slice(start, end);
    const inner = has("em") ? <em>{text}</em> : text;
    return has("strong") ? <strong key={start}>{inner}</strong> : <span key={start}>{inner}</span>;
  });
}
