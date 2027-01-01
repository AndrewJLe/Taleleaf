"use client";

import { type CSSProperties, useLayoutEffect, useRef, useState } from "react";
import { FOLD, GAP, Pages, type Spread } from "@/lib/pages";
import type { Chapter } from "@/lib/types";
import { type ChapterExtras, ChapterText, type Highlight } from "./ChapterText";

interface Props {
  chapter: Chapter;
  /** Whether it comes after the page or before it. */
  by: 1 | -1;
  notes: Highlight[];
  extras?: ChapterExtras;
  size: Spread & { height: number };
  style: CSSProperties;
}

/** What comes beside the page when that's in another chapter, for a finger to pull into view: its first, or its last. */
export function NextChapter({ chapter, by, notes, extras, size, style }: Props) {
  const flow = useRef<HTMLDivElement>(null);
  const step = size.width + GAP;
  const [page, setPage] = useState(0);
  useLayoutEffect(() => {
    if (by === -1) setPage(new Pages(flow.current!, step, chapter, false, size.across).count - 1);
  }, [by, chapter, size.across, step]);
  return (
    <div aria-hidden inert className="absolute inset-y-0 w-full" style={{ left: by * step }}>
      <div
        ref={flow}
        className="wrap-break-word"
        style={{
          ...style,
          height: size.height,
          columnWidth: size.column,
          columnGap: GAP,
          columnRule: size.across === 2 ? FOLD : undefined,
          columnFill: "auto",
          transform: `translateX(${-page * step}px)`,
        }}
      >
        <ChapterText chapter={chapter} notes={notes} extras={extras} />
      </div>
    </div>
  );
}
