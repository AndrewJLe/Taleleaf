import { useSyncExternalStore } from "react";

/**
 * On an iPhone or iPad, TaleLeaf opened from the Home Screen keeps its own books, apart from Safari's. Elsewhere an
 * installed app shares them with the browser, so there's nothing to explain.
 */
export type Where = "safari" | "home-screen" | "elsewhere";

export function whereIs(agent: string, touches: number, alone: boolean): Where {
  // An iPad says it's a Mac, but no Mac has a touch screen.
  const apple = /iPhone|iPad|iPod/.test(agent) || (/Macintosh/.test(agent) && touches > 1);
  if (!apple) return "elsewhere";
  return alone ? "home-screen" : "safari";
}

const alone = () =>
  (navigator as { standalone?: boolean }).standalone === true || matchMedia("(display-mode: standalone)").matches;

/** It can't change while the page is open. */
const never = () => () => {};
export const useWhere = (): Where =>
  useSyncExternalStore(
    never,
    () => whereIs(navigator.userAgent, navigator.maxTouchPoints, alone()),
    () => "elsewhere",
  );
