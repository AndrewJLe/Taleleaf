"use client";

import { useSyncExternalStore } from "react";

/** The last thing that was thrown away and can be brought back, wherever that happened. */
export interface Offer {
  id: number;
  label: string;
  undo: () => unknown;
}

const listeners = new Set<() => void>();
let offer: Offer | null = null;

function set(next: Offer | null) {
  offer = next;
  listeners.forEach((listener) => listener());
}

let count = 0;
export const offerUndo = (label: string, undo: () => unknown) => set({ id: ++count, label, undo });
export const endOffer = () => set(null);

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export const useOffer = () =>
  useSyncExternalStore(
    subscribe,
    () => offer,
    () => null,
  );
