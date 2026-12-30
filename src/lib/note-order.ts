import { db } from "./db";
import { inBookOrder } from "./text";
import type { Note } from "./types";

/** Room left between neighbours, so that moving one note rarely means changing any other. */
const STEP = 1024;

/** Which arrangement: the whole book's notes, or those about one person, place or chapter. */
export type RankKey = "rank" | "storyRank";

/** Pinned notes first, each half still in the order it was in. */
export const pinnedFirst = (notes: Note[]): Note[] => [
  ...notes.filter((n) => n.pinned),
  ...notes.filter((n) => !n.pinned),
];

/**
 * Notes as the reader has arranged them. One that has never been arranged comes right after the note before it
 * in the book, so new notes show up beside what they're about rather than in a heap at the end.
 */
export function inMyOrder(notes: Note[], key: RankKey = "rank"): Note[] {
  const book = inBookOrder(notes);
  const list = book.filter((n) => n[key] !== undefined).sort((a, b) => a[key]! - b[key]!);
  book.forEach((note, i) => {
    if (note[key] !== undefined) return;
    const before = book[i - 1];
    list.splice(before ? list.indexOf(before) + 1 : 0, 0, note);
  });
  return list;
}

/** The notes to save so that these come back in this order. Only the one that moved, if that's enough. */
export function rankAll(arranged: Note[], movedId: string, key: RankKey = "rank"): Note[] {
  const at = arranged.findIndex((n) => n.id === movedId);
  const moved = arranged[at];
  if (!moved) return [];
  const others = arranged.filter((n) => n !== moved);
  const settled = others.every((n, i) => n[key] !== undefined && (i === 0 || others[i - 1]![key]! < n[key]));
  if (settled && others.length > 0) {
    const low = arranged[at - 1]?.[key];
    const high = arranged[at + 1]?.[key];
    const rank = low === undefined ? high! - STEP : high === undefined ? low + STEP : (low + high) / 2;
    if (rank !== low && rank !== high) return [{ ...moved, [key]: rank }];
  }
  return arranged.map((note, i) => ({ ...note, [key]: (i + 1) * STEP })).filter((n, i) => n[key] !== arranged[i]![key]);
}

/** Keeps a new arrangement. Only the order is touched, in case a note has changed meanwhile. */
export async function arrange(arranged: Note[], movedId: string, key: RankKey = "rank"): Promise<void> {
  const changes = rankAll(arranged, movedId, key).map((n) => ({
    key: n.id,
    changes: (key === "rank" ? { rank: n.rank } : { storyRank: n.storyRank }) as Partial<Note>,
  }));
  await db.notes.bulkUpdate(changes);
}

/** Pins a note at the top of the pinned ones, or puts it back at the top of the rest. */
export async function pin(shown: Note[], note: Note, key: RankKey): Promise<void> {
  const pinned = note.pinned ? undefined : (true as const);
  await db.notes.update(note.id, { pinned });
  const others = pinnedFirst(shown).filter((n) => n.id !== note.id);
  const at = pinned ? 0 : others.filter((n) => n.pinned).length;
  await arrange([...others.slice(0, at), { ...note, pinned }, ...others.slice(at)], note.id, key);
}
