"use client";

import {
  type CSSProperties,
  type ReactNode,
  type RefObject,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { useSettings } from "@/lib/use-settings";
import type { SpringMood } from "@/spring/moods";
import { act, addSpot, call, rankSpot, refresh, setMood, type Spot } from "@/spring/stage";
import "./spring.css";

/** How much he's wanted: to keep a reader company, to say something, when he's needed, and where someone's writing. */
export const RANK = { company: 0, usual: 1, needed: 2, writing: 3 } as const;

/** Things that are said once. After so many seconds he goes back to waiting, so that he never keeps on at anyone. */
const LASTS: Partial<Record<SpringMood, number>> = { hello: 8, pointing: 8, found: 6 };

interface Wish {
  /** What he'd do here, or null if he isn't wanted for now. */
  mood: SpringMood | null;
  rank?: number;
  /** Changes with every letter written, so that he nods along. */
  beat?: number;
  /** Changes when he's wanted here over anywhere else like it. */
  wanted?: unknown;
  /** How quickly he goes about it. */
  pace?: number;
}

/**
 * Somewhere for the leaf who lives in TaleLeaf. There's only one of him, so this also says whether he's here. He only
 * acts out what the words beside him already say, so he's hidden from screen readers.
 */
export function useSpring({ mood: wish, rank = RANK.usual, beat, wanted, pace = 1 }: Wish): {
  ref: RefObject<HTMLSpanElement | null>;
  here: boolean;
  act: (what: Parameters<typeof act>[1]) => void;
} {
  const { spring, themeMotion } = useSettings();
  const ref = useRef<HTMLSpanElement>(null);
  const spot = useRef<Spot | null>(null);
  // Most places are made for him to come to at once, and keeping room from the start means nothing has to move.
  const [here, setHere] = useState(wish !== null);

  const [over, setOver] = useState<SpringMood | null>(null);
  const mood = wish !== null && over === wish ? "idle" : wish;
  useEffect(() => {
    setOver(null);
    const seconds = wish && LASTS[wish];
    if (!seconds || !here) return;
    const timer = setTimeout(() => setOver(wish), seconds * 1000);
    return () => clearTimeout(timer);
  }, [wish, here]);

  const asked = mood !== null && spring !== "never";
  // Before the browser takes a closing box away, so that he can be lifted out of it.
  useLayoutEffect(() => {
    if (!asked || !ref.current) return;
    const mine: Spot = { el: ref.current, rank, mood, pace, called: 0, onHere: setHere };
    spot.current = mine;
    setHere(true);
    const gone = addSpot(mine);
    return () => {
      spot.current = null;
      setHere(false);
      gone();
    };
    // The rest is kept up to date by the effects after this one.
  }, [asked]);
  useEffect(() => {
    if (spot.current && mood) setMood(spot.current, mood);
  }, [mood]);
  useEffect(() => {
    if (spot.current) rankSpot(spot.current, rank);
  }, [rank]);
  useEffect(() => {
    if (spot.current && wanted) call(spot.current);
  }, [wanted]);
  useEffect(() => {
    if (spot.current && beat) act(spot.current, (rig) => rig.nod());
  }, [beat]);
  useEffect(refresh, [themeMotion]);

  return { ref, here, act: (what) => spot.current && act(spot.current, what) };
}

/** Where he stands. */
export const Stand = ({
  at,
  size,
  className = "",
}: {
  at: RefObject<HTMLSpanElement | null>;
  size: number;
  className?: string;
}) => <span ref={at} aria-hidden className={`block shrink-0 ${className}`} style={{ width: size, height: size }} />;

interface Props extends Wish {
  /** How wide and tall he is, in pixels. */
  size?: number;
  className?: string;
}

/** A place for Spring by himself. */
export function Spring({ size = 96, className, ...wish }: Props) {
  const { ref } = useSpring(wish);
  const { spring } = useSettings();
  return spring !== "never" && <Stand at={ref} size={size} className={className} />;
}

/** Spring beside a few words, for places with nothing in them yet or something to say. They make room when he comes. */
export function SpringSays({ size = 76, className = "", children, ...wish }: Props & { children: ReactNode }) {
  const { ref, here } = useSpring(wish);
  return (
    <div className={`flex items-center ${className}`}>
      <span className="spring-room -ml-1" style={{ width: here ? size + 14 : 0, height: here ? size : 0 }}>
        <Stand at={ref} size={size} />
      </span>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

interface TalkProps extends Wish {
  says: string;
  /** Whether what he says is worth reading without him. Otherwise it goes when he does. */
  telling?: boolean;
  /** Whether to keep his place while he's away. */
  roomy?: boolean;
  /** Read out as it changes. */
  live?: boolean;
  size?: number;
  className?: string;
}

/** Spring, and what he's saying, standing on whatever comes next. */
export function SpringTalk({ says, telling, roomy, live, size = 92, className = "", ...wish }: TalkProps) {
  const spring = useSpring(wish);
  return <Talk {...{ says, telling, roomy, live, size, className, spring }} />;
}

export function Talk({
  says,
  telling = false,
  roomy = false,
  live = false,
  size = 92,
  className = "",
  spring: { ref, here },
}: Pick<TalkProps, "says" | "telling" | "roomy" | "live" | "size" | "className"> & {
  spring: ReturnType<typeof useSpring>;
}) {
  const never = useSettings().spring === "never";
  const open = telling || here;
  if (never && !telling) return null;
  return (
    <div
      className={`spring-talk ${className}`}
      data-open={open}
      style={{ height: open || roomy ? (never ? 34 : size) : 0 }}
    >
      {!never && <Stand at={ref} size={size} className="spring-stands -ml-1.5" />}
      <p
        role={live ? "status" : undefined}
        className={never ? "text-muted" : "spring-bubble"}
        style={{ "--tall": `${size}px` } as CSSProperties}
      >
        <span key={says} className="spring-says">
          {says}
        </span>
      </p>
    </div>
  );
}
