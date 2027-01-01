"use client";

import { type CSSProperties, useLayoutEffect, useRef, useState } from "react";
import { Pages } from "@/lib/pages";
import type { Chapter } from "@/lib/types";
import { type ChapterExtras, ChapterText, type Highlight } from "./ChapterText";

interface Props {
  chapter: Chapter;
  /** Whether it comes after the page or before it. */
  by: 1 | -1;
  notes: Highlight[];
  extras?: ChapterExtras;
  size: { width: number; height: number };
  gap: number;
  style: CSSProperties;
}

/** The page beside this one when that's in another chapter, for a finger to pull into view: its first, or its last. */
export function NextChapter({ chapter, by, notes, extras, size, gap, style }: Props) {
  const flow = useRef<HTMLDivElement>(null);
  const step = size.width + gap;
  const [page, setPage] = useState(0);
  useLayoutEffect(() => {
    if (by === -1) setPage(new Pages(flow.current!, step, chapter).count - 1);
  }, [by, chapter, step]);
  return (
    <div aria-hidden inert className="absolute inset-y-0 w-full" style={{ left: by * step }}>
      <div
        ref={flow}
        className="wrap-break-word"
        style={{
          ...style,
          height: size.height,
          columnWidth: size.width,
          columnGap: gap,
          columnFill: "auto",
          transform: `translateX(${-page * step}px)`,
        }}
      >
        <ChapterText chapter={chapter} notes={notes} extras={extras} />
      </div>
    </div>
  );
}
