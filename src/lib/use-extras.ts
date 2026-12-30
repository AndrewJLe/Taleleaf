"use client";

import { useEffect, useMemo, useState } from "react";
import type { ChapterExtras } from "@/components/ChapterText";
import { db } from "./db";
import type { Extras } from "./types";

/** The pictures and footnotes of each chapter that has any, with addresses that the pictures can be shown from. */
export function useExtras(bookId: string, extras: Extras | undefined): Map<number, ChapterExtras> {
  const [files, setFiles] = useState<Map<string, string>>(new Map());
  useEffect(() => {
    if (!extras?.pictures.length) return;
    let live = true;
    let made: string[] = [];
    db.pictures
      .where("bookId")
      .equals(bookId)
      .toArray()
      .then((all) => {
        if (!live) return;
        const next = new Map(all.map((p) => [p.id.slice(bookId.length + 1), URL.createObjectURL(p.image)]));
        made = [...next.values()];
        setFiles(next);
      })
      .catch((e: unknown) => console.error("Could not load the book's pictures", e));
    return () => {
      live = false;
      made.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [bookId, extras]);
  return useMemo(() => {
    const all = new Map<number, ChapterExtras>();
    const of = (chapter: number) => {
      const known = all.get(chapter) ?? { pictures: [], footnotes: [] };
      all.set(chapter, known);
      return known;
    };
    for (const p of extras?.pictures ?? []) of(p.chapter).pictures.push({ ...p, src: files.get(p.id) });
    for (const f of extras?.footnotes ?? []) of(f.chapter).footnotes.push(f);
    return all;
  }, [extras, files]);
}
