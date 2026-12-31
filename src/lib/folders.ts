import { askFirst } from "./ask-first";
import { newId } from "./browser";
import { db } from "./db";
import { LONGEST } from "./limits";
import type { Folder } from "./types";
import { offerUndo } from "./undo";

/** Folders of books, and of a book's characters and places. */

const STEP = 1024;

export const BOOKS = "books";
export const castScope = (bookId: string, tab: "people" | "places") => `${bookId}:${tab}`;

export const byRank = <T extends { rank?: number }>(a: T, b: T) => (a.rank ?? 0) - (b.rank ?? 0);

/** Things in an arranged order. Those that have never been arranged come after, in the order they're given. */
export function inRank<T extends { rank?: number }>(items: T[]): T[] {
  const placed = items.filter((i) => i.rank !== undefined).sort(byRank);
  return [...placed, ...items.filter((i) => i.rank === undefined)];
}

export const ranked = (ids: string[]) => ids.map((id, i) => ({ key: id, changes: { rank: (i + 1) * STEP } }));

export async function addFolder(scope: string, name: string, items: string[] = []): Promise<Folder> {
  const others = await db.folders.where("scope").equals(scope).toArray();
  // A long list of names would hide one at the end. Books' folders are all in view.
  const ranks = others.map((f) => f.rank);
  const rank = scope === BOOKS ? Math.max(0, ...ranks) + STEP : Math.min(STEP * 2, ...ranks) - STEP;
  const folder = { id: newId(), scope, name: clean(name) || "New folder", rank, items, changedAt: Date.now() };
  await db.folders.add(folder);
  return folder;
}

const clean = (name: string) => name.trim().slice(0, LONGEST.folder);

export async function renameFolder(id: string, name: string): Promise<void> {
  if (clean(name)) await db.folders.update(id, { name: clean(name), changedAt: Date.now() });
}

/** Asks first if anything has been put in it, since the sorting is what would be lost. */
export async function mayRemoveFolder({ name, items }: Folder, what: "book" | "character" | "place"): Promise<boolean> {
  if (items.length === 0) return true;
  const stays = items.length === 1 ? `The ${what} in it stays` : `The ${items.length} ${what}s in it stay`;
  return askFirst({
    title: `Remove the folder “${name}”?`,
    body: `${stays}, but won’t be grouped anymore.`,
    yes: "Remove folder",
  });
}

/** Only the folder goes. What's in it stays. */
export async function removeFolder(id: string): Promise<void> {
  const folder = await db.folders.get(id);
  if (!folder) return;
  await db.folders.delete(id);
  offerUndo(`Removed the folder “${folder.name}”`, () => db.folders.put({ ...folder, changedAt: Date.now() }));
}

export async function orderFolders(ids: string[]): Promise<void> {
  await db.folders.bulkUpdate(ranked(ids).map((r) => ({ ...r, changes: { ...r.changes, changedAt: Date.now() } })));
}

/**
 * Puts something in a folder, before something else that's in it or at the end. `same` is every name it goes by.
 * Characters and places are in one folder at a time, so they leave any other. No folder takes them out of all.
 */
export async function moveInto(
  folders: Folder[],
  to: string | null,
  same: string[],
  before: string[] | null = null,
): Promise<void> {
  const changes = moved(folders, to, same, before);
  const changedAt = Date.now();
  await db.folders.bulkUpdate(changes.map(({ id, items }) => ({ key: id, changes: { items, changedAt } })));
}

export function moved(
  folders: Folder[],
  to: string | null,
  same: string[],
  before: string[] | null = null,
): Pick<Folder, "id" | "items">[] {
  return folders.flatMap(({ id, items }) => {
    const next = items.filter((i) => !same.includes(i));
    if (id === to) {
      const at = before ? next.findIndex((i) => before.includes(i)) : -1;
      next.splice(at < 0 ? next.length : at, 0, same[0]!);
    }
    return next.join("\n") === items.join("\n") ? [] : [{ id, items: next }];
  });
}

/** Puts a book in a folder or takes it out. A book can be in several. */
export async function fileBook(folderId: string, bookId: string, inside: boolean): Promise<void> {
  await db.transaction("rw", db.folders, async () => {
    const folder = await db.folders.get(folderId);
    if (!folder) return;
    const others = folder.items.filter((i) => i !== bookId);
    await db.folders.update(folderId, { items: inside ? [...others, bookId] : others, changedAt: Date.now() });
  });
}
