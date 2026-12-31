"use client";

import { type ReactNode, useState } from "react";
import { useSettings } from "@/lib/use-settings";
import type { SpringMood } from "@/spring/moods";
import { RANK, Talk, useSpring } from "./Spring";
import "./listener.css";

interface Props {
  mood: SpringMood;
  /** What he's saying, which is also what his mood means. */
  says: string;
  /** Whether that's worth reading without him. */
  telling?: boolean;
  /** Whether to keep his place while he's away, so that a list below doesn't move. */
  roomy?: boolean;
  /** Changes with every letter written. */
  beat?: number;
  /** Whether someone has come here to write, so that he follows them even from a box that's still in use. */
  writing?: boolean;
  size?: number;
  /** When the pointer comes near, which wakes him. */
  onNear?: () => void;
  children: ReactNode;
}

/** A box to write in. Spring stands on it, and a light goes round the one he's at, to show that someone's there. */
export function Listener({
  mood,
  says,
  telling,
  roomy,
  beat = 0,
  writing = false,
  size = 96,
  onNear,
  children,
}: Props) {
  const [focused, setFocused] = useState(0);
  const [inside, setInside] = useState(false);
  const spring = useSpring({
    ...{ mood, beat },
    rank: writing || inside ? RANK.writing : RANK.usual,
    wanted: focused + beat,
  });
  const never = useSettings().spring === "never";
  // Elsewhere he may only be reading to himself.
  const thinking = telling === true && (mood === "thinking" || mood === "reading");
  const lit = never ? inside : spring.here;
  return (
    <div
      className="listener"
      data-busy={!lit ? "no" : thinking ? "yes" : "calm"}
      onPointerEnter={onNear}
      onFocus={(e) => {
        if (!e.target.matches("input, textarea")) return;
        setInside(true);
        setFocused((n) => n + 1);
      }}
      onBlur={() => setInside(false)}
    >
      <Talk {...{ says, telling, roomy, size, spring }} live={thinking} />
      <div className="listener-box">
        <span className="listener-light" aria-hidden>
          <span />
          <span />
        </span>
        <div className="relative rounded-[10px] bg-page">{children}</div>
      </div>
    </div>
  );
}
