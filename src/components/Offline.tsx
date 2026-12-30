"use client";

import { usePathname } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";

/** Keeps the app on this device, so that it opens without the internet. */
export function Offline() {
  const path = usePathname();
  useEffect(() => {
    // While the app is being worked on, a kept copy would hide every change.
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    keep(path).catch((e: unknown) => {
      if (navigator.onLine) console.error("TaleLeaf could not be kept for use without the internet", e);
    });
  }, [path]);
  return null;
}

/** Keeps a page and what it needs. Going to it from another page only loads part of it, so it's fetched whole. */
async function keep(path: string) {
  await navigator.serviceWorker.register("/sw.js");
  await navigator.serviceWorker.ready;
  const pages = await caches.open("taleleaf-pages");
  for (const address of new Set([path, "/library"])) await pages.add(location.origin + address);
  // What was loaded before there was anything to keep it.
  const own = performance
    .getEntriesByType("resource")
    .map((r) => r.name)
    .filter((f) => f.startsWith(`${location.origin}/_next/static/`));
  const files = await caches.open("taleleaf-files");
  const missing = await Promise.all(own.map(async (f) => ((await files.match(f)) ? [] : [f])));
  await Promise.allSettled(missing.flat().map((f) => files.add(f)));
}

function subscribe(listener: () => void) {
  window.addEventListener("online", listener);
  window.addEventListener("offline", listener);
  return () => {
    window.removeEventListener("online", listener);
    window.removeEventListener("offline", listener);
  };
}

export const useOnline = () =>
  useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true,
  );
