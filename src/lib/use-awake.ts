"use client";

import { useEffect } from "react";

/** Keeps the screen from turning itself off for as long as `on` is true, where the browser can. */
export function useAwake(on: boolean) {
  useEffect(() => {
    if (!on || !("wakeLock" in navigator)) return;
    let over = false;
    let asking = false;
    let lock: WakeLockSentinel | null = null;

    async function ask() {
      if (over || asking || document.visibilityState !== "visible" || (lock && !lock.released)) return;
      asking = true;
      try {
        lock = await navigator.wakeLock.request("screen");
        // Listening may have stopped before the answer came.
        if (over) await lock.release();
      } catch {
        // The device can say no, such as when its battery is low. The screen then turns off as it usually does.
      } finally {
        asking = false;
      }
    }

    void ask();
    // Browsers let go of it whenever the page is out of sight.
    document.addEventListener("visibilitychange", ask);
    return () => {
      over = true;
      document.removeEventListener("visibilitychange", ask);
      lock?.release().catch(() => {});
    };
  }, [on]);
}
