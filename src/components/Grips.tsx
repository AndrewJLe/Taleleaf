"use client";

import { type RefObject, useLayoutEffect, useState } from "react";
import type { View } from "@/lib/marker";
import { boxAt } from "@/lib/pages";

interface Props {
  flow: RefObject<HTMLElement | null>;
  /** What these are placed in. */
  sheet: RefObject<HTMLElement | null>;
  span: { start: number; end: number };
  view: View;
}

interface Spot {
  x: number;
  top: number;
  height: number;
  /** How far past the line its knob goes. */
  out: number;
}

/** The ends of words picked with a finger, for moving them. See use-touch-select.ts. */
export function Grips({ flow, sheet, span: { start, end }, view }: Props) {
  const [at, setAt] = useState<{ start: Spot | null; end: Spot | null }>({ start: null, end: null });
  useLayoutEffect(() => {
    const words = flow.current;
    const around = sheet.current?.getBoundingClientRect();
    const edge = sheet.current?.parentElement?.getBoundingClientRect().bottom;
    if (!words || !around || edge === undefined) return;
    /** Nothing for an end that's on another page. */
    const spot = (offset: number, after: boolean): Spot | null => {
      const box = offset >= view.from.offset && offset < view.to.offset ? boxAt(words, offset) : null;
      // Under the last line of the page there's less room before it's cut off.
      const out = after && box ? Math.min(18, edge - box.bottom - 1) : 18;
      return (
        box && { x: (after ? box.right : box.left) - around.left, top: box.top - around.top, height: box.height, out }
      );
    };
    setAt({ start: spot(start, false), end: spot(end - 1, true) });
  }, [end, flow, sheet, start, view]);

  return (["start", "end"] as const).map((side) => {
    const spot = at[side];
    return (
      spot && (
        <span
          key={side}
          data-grip={side}
          aria-hidden
          // Big enough for a finger, mostly away from the words.
          className="absolute z-10 w-11 -translate-x-1/2 touch-none select-none"
          style={{ left: spot.x, top: side === "start" ? spot.top - 30 : spot.top, height: spot.height + 30 }}
        >
          <span
            className="absolute left-1/2 w-0.5 -translate-x-1/2 bg-leaf"
            style={{ top: side === "start" ? 24 : 0, height: spot.height + 6 }}
          />
          <span
            className="absolute left-1/2 size-4 -translate-x-1/2 rounded-full bg-leaf"
            style={side === "start" ? { top: 12 } : { top: spot.height + spot.out - 16 }}
          />
        </span>
      )
    );
  });
}
