"use client";

import { type GuideEntry, isNamed } from "@/lib/guide";
import { OUTLINES } from "@/lib/leaves";
import { css, inkOn } from "@/lib/shade";
import { initial } from "@/lib/story";
import type { LeafShape } from "@/lib/types";

const SIZES = {
  small: ["size-9.5", "text-base", "text-[13px]"],
  medium: ["size-13", "text-[1.4rem]", "text-[1.1rem]"],
  large: ["size-16", "text-[1.7rem]", "text-[1.4rem]"],
} as const;
const CORNERS: Partial<Record<LeafShape, string>> = {
  leaf: "rounded-tl-[11%] rounded-tr-[50%] rounded-br-[11%] rounded-bl-[50%]",
  pin: "rounded-[50%] rounded-bl-[11%]",
};

/**
 * Someone's or somewhere's letters on their leaf. An outline means they've died, and grey that nobody knows who it is,
 * unless the reader has picked a colour.
 */
export function Leaf({ entry, size = "small" }: { entry: GuideEntry; size?: keyof typeof SIZES }) {
  const letters = initial(entry);
  const { shape = entry.kind === "character" ? "leaf" : "pin", color } = entry.leaf ?? {};
  const outline = OUTLINES[shape];
  const died = entry.died !== undefined;
  const unknown = !isNamed(entry) && !entry.renamed;
  const [box, one, two] = SIZES[size];
  const tone = died
    ? "border-edge text-muted"
    : color
      ? ""
      : unknown
        ? "bg-shell text-muted"
        : "bg-note text-leaf-strong";
  const paint = died
    ? { borderColor: color && css(color) }
    : color && { backgroundColor: css(color), color: inkOn(color) };
  // An outline is drawn, so its colours go on the drawing and only the letters' colour on what's around it.
  const { backgroundColor, borderColor, ...ink } = { backgroundColor: undefined, borderColor: undefined, ...paint };
  return (
    <span
      aria-hidden
      className={`relative grid shrink-0 place-items-center font-serif leading-none font-semibold ${box} ${[...letters].length > 1 ? two : one} ${
        outline ? tone.replace(/\b(bg|border)-\S+/g, "") : `${CORNERS[shape]} ${died ? "border-[1.5px]" : ""} ${tone}`
      }`}
      style={outline ? ink : paint}
    >
      {outline && (
        <svg viewBox="-3 -3 106 106" className="absolute inset-0 size-full">
          <path
            d={outline.path}
            strokeLinejoin="round"
            strokeWidth="4"
            className={died ? "fill-none stroke-edge" : color ? "" : unknown ? "fill-shell" : "fill-note"}
            style={died ? { stroke: borderColor } : { fill: backgroundColor }}
          />
        </svg>
      )}
      <span className="relative" style={outline && { top: `${(outline.middle - 50) / 25}em` }}>
        {letters}
      </span>
    </span>
  );
}
