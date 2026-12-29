import { useEffect, useRef, useState } from "react";

/**
 * Plays a short scene as a loop of numbered steps, each lasting so many milliseconds. It only runs while
 * it's on screen. People who'd rather nothing moved get `still`, the step that shows the whole idea.
 */
export function useScenes(times: number[], still: number) {
  const stage = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [seen, setSeen] = useState(false);
  const running = playing && seen;

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setPlaying(false);
      setStep(still);
    }
  }, [still]);

  useEffect(() => {
    let near = false;
    const check = () => setSeen(near && document.visibilityState === "visible");
    const watcher = new IntersectionObserver(
      ([entry]) => {
        near = entry!.isIntersecting;
        check();
      },
      { threshold: 0.35 },
    );
    watcher.observe(stage.current!);
    document.addEventListener("visibilitychange", check);
    return () => {
      watcher.disconnect();
      document.removeEventListener("visibilitychange", check);
    };
  }, []);

  /** What's left of the current step, so that pausing doesn't start it over. */
  const left = useRef({ step: -1, time: 0 });
  useEffect(() => {
    if (!running) return;
    if (left.current.step !== step) left.current = { step, time: times[step]! };
    const began = performance.now();
    const timer = setTimeout(() => setStep((step + 1) % times.length), left.current.time);
    return () => {
      clearTimeout(timer);
      left.current.time = Math.max(0, left.current.time - (performance.now() - began));
    };
  }, [running, step, times]);

  return { stage, step, setStep, playing, setPlaying, running };
}
