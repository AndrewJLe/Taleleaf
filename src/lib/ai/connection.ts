"use client";

import { useSyncExternalStore } from "react";
import { PROVIDERS, type ProviderId } from "./providers";

/** The AI a reader has connected. It's kept in this browser and never sent to TaleLeaf. */
export interface Connection {
  provider: ProviderId;
  key: string;
}

const STORAGE_KEY = "taleleaf-ai";
const listeners = new Set<() => void>();
let current: Connection | null | undefined;

export function parseConnection(saved: string | null): Connection | null {
  try {
    const { provider, key } = JSON.parse(saved ?? "null") ?? {};
    return Object.hasOwn(PROVIDERS, provider) && typeof key === "string" && key ? { provider, key } : null;
  } catch {
    return null;
  }
}

export function getConnection(): Connection | null {
  if (current === undefined) {
    try {
      current = parseConnection(localStorage.getItem(STORAGE_KEY));
    } catch {
      // Storage can be blocked. A connection then lasts until the page is closed.
      current = null;
    }
  }
  return current;
}

export function setConnection(next: Connection | null) {
  current = next;
  try {
    if (next) localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // See getConnection().
  }
  listeners.forEach((listener) => listener());
}

/** Keeps other open tabs in step. */
function onStorage(event: StorageEvent) {
  if (event.key !== STORAGE_KEY && event.key !== null) return;
  current = parseConnection(event.newValue);
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  if (listeners.size === 0) window.addEventListener("storage", onStorage);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener("storage", onStorage);
  };
}

/** The connection and its service, or null if there isn't one. */
export function useConnection() {
  const connection = useSyncExternalStore(subscribe, getConnection, () => null);
  return connection && { ...connection, ...PROVIDERS[connection.provider] };
}
