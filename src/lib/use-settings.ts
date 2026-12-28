"use client";

import { useSyncExternalStore } from "react";
import {
  DEFAULTS,
  DEVICE_DARK,
  type Mode,
  modeFor,
  parseSettings,
  pickMode,
  type Settings,
  SETTINGS_KEY,
} from "./settings";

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

const deviceDark = () => window.matchMedia(DEVICE_DARK).matches;
const shownMode = () => modeFor(read(), deviceDark());

function show(next: Settings) {
  current = next;
  document.documentElement.dataset.mode = shownMode();
  document.documentElement.dataset.leaves = next.leaves ? "on" : "off";
  document.documentElement.dataset.leafMotion = next.leafMotion ? "on" : "off";
  listeners.forEach((listener) => listener());
}

/** The device going dark or light. */
const onDevice = () => show(read());

/** Keeps other open tabs in step. */
function onStorage(event: StorageEvent) {
  if (event.key === SETTINGS_KEY || event.key === null) show(parseSettings(event.newValue));
}

function subscribe(listener: () => void) {
  if (listeners.size === 0) {
    window.addEventListener("storage", onStorage);
    window.matchMedia(DEVICE_DARK).addEventListener("change", onDevice);
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size > 0) return;
    window.removeEventListener("storage", onStorage);
    window.matchMedia(DEVICE_DARK).removeEventListener("change", onDevice);
  };
}

export function useSettings(): Settings {
  return useSyncExternalStore(subscribe, read, () => DEFAULTS);
}

/** The mode on screen, which can come from the device. */
export function useMode(): Mode {
  return useSyncExternalStore(subscribe, shownMode, () => DEFAULTS.mode);
}

export function chooseMode(mode: Mode) {
  updateSettings(pickMode(read(), mode, deviceDark()));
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
