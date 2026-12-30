import { Fragment, memo, type ReactNode } from "react";
import { type Color, PLAIN } from "@/lib/colors";
import { blockStarts, noteAt } from "@/lib/text";
import type { Block, Chapter, Footnote, Picture } from "@/lib/types";

/** What goes with a chapter's words. */
export interface ChapterExtras {
  pictures: (Picture & { src: string | undefined })[];
  footnotes: Footnote[];
}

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
  flash?: (Span & { id?: number }) | null;
  /** Words to point out while something they back up is being looked at. */
  traced?: Span | null;
  extras?: ChapterExtras;
}

/** One chapter as blocks marked with their offsets, so any character can be found again. */
export const ChapterText = memo(function ChapterText({ chapter, notes, flash = null, traced = null, extras }: Props) {
  const starts = blockStarts(chapter.blocks);
  return chapter.blocks.map((block, i) => {
    const start = starts[i]!;
    const inside = notes.filter((n) => n.start < start + block.text.length && n.end > start);
    const feet = extras?.footnotes.filter((f) => f.start >= start && f.start <= start + block.text.length) ?? NO_FEET;
    const last = i === chapter.blocks.length - 1;
    // Inside the paragraph, because finding a place in the chapter goes by its paragraphs.
    const pictures = (after: boolean) =>
      extras?.pictures
        .filter((p) => (after ? last && p.at > start : p.at === start))
        .map((p) => <PictureView key={p.id} picture={p} />);
    const here = <T extends Span>(span: T | null) =>
      span && span.start < start + block.text.length && span.end > start ? span : null;
    const text = (
      <Styled block={block} start={start} notes={inside} flash={here(flash)} traced={here(traced)} feet={feet} />
    );
    return block.kind === "heading" ? (
      <h2
        key={i}
        data-start={start}
        className="mb-[0.6em] break-after-avoid text-[1.35em] leading-tight font-semibold whitespace-pre-line"
      >
        {pictures(false)}
        {text}
        {pictures(true)}
      </h2>
    ) : (
      <p
        key={i}
        data-start={start}
        className="mb-(--paragraph-gap) whitespace-pre-line [orphans:var(--together,2)] [widows:var(--together,2)]"
      >
        {pictures(false)}
        {text}
        {pictures(true)}
      </p>
    );
  });
});

const NO_FEET: Footnote[] = [];

/** A picture from the book. It has no words of its own, so it doesn't move any place in the text. */
function PictureView({ picture }: { picture: ChapterExtras["pictures"][number] }) {
  return (
    <span className="book-picture">
      <button
        data-picture={picture.id}
        aria-label={picture.alt ? `Picture: ${picture.alt}` : "Picture"}
        title="Look closer"
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- it's a file on this device */}
        <img
          src={picture.src}
          alt=""
          draggable={false}
          // Its space is there before it loads, so that pages never have to be worked out again.
          style={{
            aspectRatio: `${picture.width} / ${picture.height}`,
            width: `min(100%, ${picture.width}px, calc(var(--picture, 60dvh) * ${picture.width / picture.height}))`,
          }}
        />
      </button>
    </span>
  );
}

/** Cuts a block wherever styling or a highlight begins or ends, and styles each piece. */
function Styled({
  block,
  start,
  notes,
  flash,
  traced,
  feet,
}: {
  block: Block;
  start: number;
  notes: Highlight[];
  flash: (Span & { id?: number }) | null;
  traced: Span | null;
  feet: Footnote[];
}) {
  if (block.marks.length === 0 && notes.length === 0 && feet.length === 0 && !flash && !traced) return block.text;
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
      ...feet.flatMap((f) => [f.start - start, f.end - start]),
      ...[...block.marks, ...spans, trace, lit].flatMap((s) => (s ? [s.start, s.end] : [])),
    ]),
  ].sort((a, b) => a - b);

  /** The mark of a footnote that the book's words leave out. Drawn by the style sheet, so it isn't one of them. */
  const left = (at: number) =>
    feet
      .filter((f) => f.start === f.end && f.start - start === at)
      .map((f) => <FootMark key={`f${f.start}${f.mark}`} foot={f} />);

  return edges.slice(0, -1).map((from, i) => {
    const to = edges[i + 1]!;
    const has = (kind: "em" | "strong") => block.marks.some((m) => m.kind === kind && m.start <= from && m.end >= to);
    const covers = (s: Span | null) => s !== null && s.start <= from && s.end >= to;
    const mark = noteAt(notes, start + from);
    const text = block.text.slice(from, to);
    let piece = has("em") ? <em>{text}</em> : <>{text}</>;
    if (has("strong")) piece = <strong>{piece}</strong>;
    if (covers(trace)) piece = <span className="traced">{piece}</span>;
    // A new number starts the light again, for the same words chosen twice.
    if (covers(lit))
      piece = (
        <span key={flash?.id} className="flash">
          {piece}
        </span>
      );
    const foot = feet.find((f) => f.start < f.end && f.start - start <= from && f.end - start >= to);
    if (foot) piece = <FootMark foot={foot}>{piece}</FootMark>;
    const after = left(to);
    if (!mark)
      return (
        <Fragment key={from}>
          <span>{piece}</span>
          {after}
        </Fragment>
      );
    return (
      <Fragment key={from}>
        <mark
          data-id={mark.id}
          data-color={mark.color ?? PLAIN}
          className="marked cursor-pointer box-decoration-clone py-[0.12em]"
        >
          {piece}
        </mark>
        {after}
      </Fragment>
    );
  });
}

function FootMark({ foot, children }: { foot: Footnote; children?: ReactNode }) {
  return (
    <button
      data-foot={`${foot.start}:${foot.end}`}
      data-mark={children ? undefined : foot.mark}
      aria-label={`Footnote ${foot.mark}`}
      className="foot-mark"
    >
      {children}
    </button>
  );
}
