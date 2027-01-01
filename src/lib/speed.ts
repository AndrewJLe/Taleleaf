import { useEffect, useRef, useState } from "react";

/** Characters a minute, until it's known how fast someone reads: about 240 words. */
export const USUAL = 1350;
/** Anything outside this is skimming, or a page left open. */
const SLOWEST = 250;
const FASTEST = 4500;
/** How much each page counts towards the average. */
const WEIGHT = 0.12;
/** The most that's read before moving on, in characters. More than this is a jump. */
const FURTHEST = 6000;
const KEY = "taleleaf:speed";

/** Someone's reading speed, after they've read some more. */
export function learn(speed: number, characters: number, ms: number): number {
  if (characters <= 100 || characters > FURTHEST) return speed;
  const now = characters / (ms / 60_000);
  return now < SLOWEST || now > FASTEST ? speed : speed + WEIGHT * (now - speed);
}

export function timeLeft(characters: number, speed: number): string {
  const minutes = Math.round(characters / speed);
  if (minutes < 1) return "under a minute left";
  if (minutes < 60) return `${minutes} min left`;
  const hours = Math.floor(minutes / 60);
  return `${hours} hr ${minutes % 60} min left`;
}

/** How long something takes to read, to help decide whether to start on it. */
export function timeFor(characters: number, speed: number): string {
  const minutes = Math.round(characters / speed);
  if (minutes < 2) return minutes < 1 ? "Under a minute" : "About a minute";
  if (minutes < 60) return `About ${minutes} minutes`;
  return `About ${Math.floor(minutes / 60)} hr ${minutes % 60} min`;
}

/** How fast someone reads, going by how long they spend before moving on. `at` is where they are, in characters. */
export function useReadingSpeed(at: number | null): number {
  const [speed, setSpeed] = useState(() => {
    const saved = Number(localStorage.getItem(KEY));
    return saved >= SLOWEST && saved <= FASTEST ? saved : USUAL;
  });
  const last = useRef<{ at: number; time: number } | null>(null);
  useEffect(() => {
    // Time spent in another tab isn't reading.
    const away = () => {
      last.current = null;
    };
    document.addEventListener("visibilitychange", away);
    return () => document.removeEventListener("visibilitychange", away);
  }, []);
  useEffect(() => {
    // Time spent on anything else isn't either.
    if (at === null) last.current = null;
    if (at === null || at === last.current?.at) return;
    const before = last.current;
    last.current = { at, time: Date.now() };
    if (!before) return;
    const next = learn(speed, at - before.at, Date.now() - before.time);
    if (next === speed) return;
    setSpeed(next);
    try {
      localStorage.setItem(KEY, String(Math.round(next)));
    } catch {
      // It's worked out afresh next time.
    }
  }, [at, speed]);
  return speed;
}
