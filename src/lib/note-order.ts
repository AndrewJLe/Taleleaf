import { db } from "./db";
import { inBookOrder } from "./text";
import type { Note } from "./types";

/** Room left between neighbours, so that moving one note rarely means changing any other. */
const STEP = 1024;

/**
 * Notes as the reader has arranged them. One that has never been arranged comes right after the note before it
 * in the book, so new notes show up beside what they're about rather than in a heap at the end.
 */
export function inMyOrder(notes: Note[]): Note[] {
  const book = inBookOrder(notes);
  const list = book.filter((n) => n.rank !== undefined).sort((a, b) => a.rank! - b.rank!);
  book.forEach((note, i) => {
    if (note.rank !== undefined) return;
    const before = book[i - 1];
    list.splice(before ? list.indexOf(before) + 1 : 0, 0, note);
  });
  return list;
}

/** The notes to save so that these come back in this order. Only the one that moved, if that's enough. */
export function rankAll(arranged: Note[], movedId: string): Note[] {
  const at = arranged.findIndex((n) => n.id === movedId);
  const moved = arranged[at];
  if (!moved) return [];
  const others = arranged.filter((n) => n !== moved);
  const settled = others.every((n, i) => n.rank !== undefined && (i === 0 || others[i - 1]!.rank! < n.rank));
  if (settled && others.length > 0) {
    const low = arranged[at - 1]?.rank;
    const high = arranged[at + 1]?.rank;
    const rank = low === undefined ? high! - STEP : high === undefined ? low + STEP : (low + high) / 2;
    if (rank !== low && rank !== high) return [{ ...moved, rank }];
  }
  return arranged.map((note, i) => ({ ...note, rank: (i + 1) * STEP })).filter((n, i) => n.rank !== arranged[i]!.rank);
}

/** Keeps a new arrangement. Only the order is touched, in case a note has changed meanwhile. */
export async function arrange(arranged: Note[], movedId: string): Promise<void> {
  const changes = rankAll(arranged, movedId).map(({ id, rank }) => ({ key: id, changes: { rank } }));
  await db.notes.bulkUpdate(changes);
}
