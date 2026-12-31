import { useCallback, useEffect, useState } from "react";

/** How long before someone has gone quiet, and before they seem to have gone, in milliseconds. */
const QUIET = 15_000;
const AWAY = 90_000;

export type Attention = "here" | "quiet" | "away";

/** Whether the reader has done anything lately. Any change to what's watched counts, and so does calling `wake`. */
export function useAttention(...watched: unknown[]): [Attention, wake: () => void] {
  const [attention, setAttention] = useState<Attention>("here");
  const [woken, setWoken] = useState(0);
  useEffect(() => {
    setAttention("here");
    const timers = [setTimeout(() => setAttention("quiet"), QUIET), setTimeout(() => setAttention("away"), AWAY)];
    return () => timers.forEach(clearTimeout);
  }, [woken, ...watched]);
  return [attention, useCallback(() => setWoken((n) => n + 1), [])];
}
