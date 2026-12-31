"use client";

import { useCallback, useSyncExternalStore } from "react";

/** Whether the screen is narrower than this many pixels. The same as `max-sm` at 640 and `max-md` at 768. */
export function useNarrow(than: number): boolean {
  const query = `(max-width: ${than - 0.02}px)`;
  const subscribe = useCallback(
    (changed: () => void) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", changed);
      return () => list.removeEventListener("change", changed);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false,
  );
}
