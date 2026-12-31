"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { useMemo } from "react";
import { newId } from "./browser";
import { db } from "./db";
import { newerTags, tagging } from "./tag-color";
import { LONGEST } from "./limits";
import type { Note, NoteTag, Shade } from "./types";
import { offerUndo } from "./undo";

/** Tags for notes. Each book has its own, and a note keeps their ids, so renaming one changes it everywhere. */

/** Given to new tags in turn, so that those in a book are easy to tell apart. */
export const TAG_COLORS: Shade[] = [
  [43, 88, 76],
  [203, 70, 80],
  [150, 42, 76],
  [340, 72, 84],
  [265, 58, 84],
  [22, 82, 78],
  [178, 45, 74],
  [80, 46, 74],
  [232, 58, 82],
  [6, 74, 80],
];

const clean = (name: string) =>
  name
    .replace(/^[\s#]+/, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, LONGEST.tag);
const alike = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
const byName = (a: NoteTag, b: NoteTag) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" });

const NONE: NoteTag[] = [];

/** A book's tags, by name. */
export function useTags(bookId: string): NoteTag[] {
  const saved = useLiveQuery(() => db.labels.where("bookId").equals(bookId).toArray(), [bookId]) ?? NONE;
  return useMemo(() => [...saved].sort(byName), [saved]);
}

/** Those a note has, leaving out any that have been deleted. */
export const tagsOf = (ids: string[] | undefined, all: NoteTag[]) => all.filter((t) => ids?.includes(t.id));

/** The colour that the fewest of these tags have. */
export function freshShade(all: NoteTag[]): Shade {
  const times = (shade: Shade) => all.filter((t) => t.shade.join() === shade.join()).length;
  return TAG_COLORS.reduce((best, next) => (times(next) < times(best) ? next : best));
}

/** Finds a book's tag by name, or makes it, in a colour if one was chosen. Null if there's nothing to call it. */
export async function tagNamed(bookId: string, name: string, shade?: Shade): Promise<string | null> {
  const wanted = clean(name);
  if (!wanted) return null;
  return db.transaction("rw", db.labels, async () => {
    const all = await db.labels.where("bookId").equals(bookId).toArray();
    const same = all.find((t) => alike(t.name, wanted));
    if (same) return same.id;
    const tag: NoteTag = {
      id: newId(),
      bookId,
      name: wanted,
      shade: shade ?? freshShade(all),
      changedAt: Date.now(),
    };
    await db.labels.add(tag);
    return tag.id;
  });
}

/** Another tag may have the name already, and two the same couldn't be told apart. */
export async function renameTag(tag: NoteTag, name: string): Promise<boolean> {
  const next = clean(name);
  if (!next || next === tag.name) return true;
  const others = await db.labels.where("bookId").equals(tag.bookId).toArray();
  if (others.some((t) => t.id !== tag.id && alike(t.name, next))) return false;
  await db.labels.update(tag.id, { name: next, changedAt: Date.now() });
  return true;
}

export const recolorTag = (tag: NoteTag, shade: Shade) => db.labels.update(tag.id, { shade, changedAt: Date.now() });

/** Notes keep its id, so bringing it back puts it on all of them again. */
export async function deleteTag(tag: NoteTag): Promise<void> {
  await db.labels.delete(tag.id);
  offerUndo(`Deleted the tag “${tag.name}”`, () => db.labels.put({ ...tag, changedAt: Date.now() }));
}

async function change(note: Note, to: (tags: string[]) => string[]): Promise<void> {
  await db.transaction("rw", db.notes, async () => {
    const now = await db.notes.get(note.id);
    if (!now) return;
    await db.notes.update(note.id, tagging(now, to(now.tags ?? [])));
  });
}

export const tagNote = (note: Note, id: string) => change(note, (tags) => newerTags(tags, [id]));
export const untagNote = (note: Note, id: string) => change(note, (tags) => tags.filter((t) => t !== id));

const TYPED = /(^|\s)#(\p{L}[\p{L}\p{N}_-]*)(?=\s)/gu;

/** Takes "#clue" out of some text once it's been finished with a space, and says which tags were asked for. */
export function pullTags(text: string): { text: string; names: string[] } {
  const names: string[] = [];
  const left = text.replace(TYPED, (_, before: string, name: string) => {
    names.push(name);
    return before;
  });
  // The space that finished it isn't needed where there's one before it, or nothing at all.
  return names.length === 0 ? { text, names } : { text: left.replace(/^ +/, "").replace(/(\S) {2,}/g, "$1 "), names };
}
