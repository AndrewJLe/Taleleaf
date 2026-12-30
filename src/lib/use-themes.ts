"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { createContext, useContext, useMemo } from "react";
import { type Color, PLAIN } from "./colors";
import { db } from "./db";
import { saveProfile } from "./profile";
import { tagIn } from "./tag-color";
import { allThemes, inksOf, labelIn, themeFor } from "./themes";
import type { HighlightTheme, Ink, NoteTag } from "./types";

/** The book on screen, for whatever needs to know which highlight colours it uses. */
export const BookId = createContext<string | null>(null);

export interface Themes {
  /** Every theme, even deleted ones. */
  all: HighlightTheme[];
  /** The one the book on screen uses. */
  theme: HighlightTheme;
  /** The usual one, for books without one of their own. */
  usual: HighlightTheme;
  /** Its colours. */
  inks: Ink[];
  /** Every book's tags, which highlights can have their colour from. */
  labels: NoteTag[];
  /** What to call a colour, or the tag that a highlight has its colour from. */
  labelOf: (color: Color) => string;
}

const NONE: never[] = [];

export function useThemes(bookId: string | null = null): Themes {
  const around = useContext(BookId);
  const id = bookId ?? around;
  const saved = useLiveQuery(() => db.themes.toArray()) ?? NONE;
  const tags = useLiveQuery(() => db.tags.toArray()) ?? NONE;
  const labels = useLiveQuery(() => db.labels.toArray()) ?? NONE;
  const mine = useLiveQuery(async () => (await db.profile.get("me"))?.theme);
  const own = useLiveQuery(async () => (id ? (await db.books.get(id))?.theme : undefined), [id]);
  return useMemo(() => {
    const all = allThemes(saved, tags);
    const theme = themeFor(all, own, mine);
    const labelOf = (color: Color) => {
      const from = tagIn(color);
      if (from === undefined) return labelIn(all, color);
      const tag = labels.find((t) => t.id === from);
      return tag ? `#${tag.name}` : labelIn(all, PLAIN);
    };
    return { all, theme, usual: themeFor(all, undefined, mine), inks: inksOf(theme), labelOf, labels };
  }, [saved, tags, labels, own, mine]);
}

export const applyTheme = (bookId: string, theme: string) => db.books.update(bookId, { theme });
export const makeUsual = (theme: string) => saveProfile({ theme });
