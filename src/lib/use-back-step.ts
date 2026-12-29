import { useEffect, useRef, useState } from "react";

const MARK = "taleleafBack";
/** Long enough for a screen that's closing to take its own step out of the history first, in milliseconds. */
const SETTLE = 350;

/**
 * Lets the browser's back button, or a swipe on a phone, go back a step inside the book instead of leaving it.
 * While there's somewhere to go back to, one extra step waits in the browser's history. `paused` is for when
 * another screen that does the same is on top.
 */
export function useBackStep(on: boolean, paused: boolean, onBack: () => void) {
  const waiting = useRef(false);
  /** Whether the next step back was made here, rather than by the reader. */
  const own = useRef(false);
  const [used, setUsed] = useState(0);
  const act = useRef(onBack);
  useEffect(() => {
    act.current = onBack;
  });

  useEffect(() => {
    if (paused || on === waiting.current) return;
    const timer = setTimeout(() => {
      if (on) {
        window.history.pushState({ [MARK]: true }, "");
      } else if (window.history.state?.[MARK]) {
        own.current = true;
        window.history.back();
      }
      waiting.current = on;
    }, SETTLE);
    return () => clearTimeout(timer);
  }, [on, paused, used]);

  useEffect(() => {
    const onPop = (event: PopStateEvent) => {
      if (own.current) {
        own.current = false;
        return;
      }
      // Coming back to the extra step only means that something on top of it has closed.
      if (!waiting.current || event.state?.[MARK]) return;
      waiting.current = false;
      act.current();
      setUsed((n) => n + 1);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
}
