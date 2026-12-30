"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { useMemo } from "react";
import { ALL_COLORS, type Color, COLORS } from "./colors";
import { db } from "./db";
import type { Tag } from "./types";

/** A highlight colour as the reader has it: with their name for it, if they've given it one. */
export interface Tagged {
  id: Color;
  name: string;
  /** Their name for it, or else the colour. */
  label: string;
  on: boolean;
}

const colorName = (color: Color) => color[0]!.toUpperCase() + color.slice(1);

/** Every colour, with what the reader has changed about it. */
export function tagged(saved: Tag[]): Tagged[] {
  return ALL_COLORS.map((id) => {
    const tag = saved.find((t) => t.id === id);
    const name = tag?.name ?? "";
    return { id, name, label: name || colorName(id), on: tag?.on ?? (COLORS as readonly Color[]).includes(id) };
  });
}

const NONE: Tag[] = [];

export function useTags(): { all: Tagged[]; offered: Tagged[]; labelOf: (color: Color) => string } {
  const saved = useLiveQuery(() => db.tags.toArray()) ?? NONE;
  return useMemo(() => {
    const all = tagged(saved);
    return {
      all,
      offered: all.filter((t) => t.on),
      labelOf: (color) => all.find((t) => t.id === color)?.label ?? colorName(color),
    };
  }, [saved]);
}

/** Names a colour, or adds or removes it. Highlights keep their colour either way. */
export async function saveTag({ id, name, on }: Pick<Tagged, "id" | "name" | "on">): Promise<void> {
  await db.tags.put({ id, name: name.trim().slice(0, 40), on, changedAt: Date.now() });
}
