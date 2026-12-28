"use client";

import { useSyncExternalStore } from "react";
import { DEFAULTS, parseSettings, type Settings, SETTINGS_KEY } from "./settings";

const listeners = new Set<() => void>();
let current: Settings | null = null;

function read(): Settings {
  if (!current) {
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(SETTINGS_KEY);
    } catch {
      // Storage can be blocked. Settings then last until the page is closed.
    }
    current = parseSettings(saved);
  }
  return current;
}

function show(next: Settings) {
  current = next;
  document.documentElement.dataset.mode = next.mode;
  document.documentElement.dataset.leaves = next.leaves ? "on" : "off";
  document.documentElement.dataset.leafMotion = next.leafMotion ? "on" : "off";
  listeners.forEach((listener) => listener());
}

/** Keeps other open tabs in step. */
function onStorage(event: StorageEvent) {
  if (event.key === SETTINGS_KEY || event.key === null) show(parseSettings(event.newValue));
}

function subscribe(listener: () => void) {
  if (listeners.size === 0) window.addEventListener("storage", onStorage);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener("storage", onStorage);
  };
}

export function useSettings(): Settings {
  return useSyncExternalStore(subscribe, read, () => DEFAULTS);
}

export function updateSettings(change: Partial<Settings>) {
  const next = { ...read(), ...change };
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
  } catch {
    // See read().
  }
  show(next);
}
