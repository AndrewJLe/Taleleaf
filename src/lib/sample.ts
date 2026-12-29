import { db } from "./db";
import { GUIDE_VERSION } from "./guide";
import type { Asked, GuidePart } from "./types";

/**
 * The sample book comes with a guide to its first chapters and some answered questions, so that anyone can
 * see what TaleLeaf does without connecting an AI. Both follow the reading marker, like the real thing.
 * They're written in tests/fixtures/hound.ts and built by tests/sample.test.ts.
 */
export const SAMPLE = {
  /** See bookKey in db.ts. */
  id: "1nkd8ypu7651h4d3ll9429",
  file: "/samples/hound-of-the-baskervilles.epub",
  extras: "/samples/hound-of-the-baskervilles.json",
  /** Where the story starts. Before it is only a dedication. */
  start: { chapter: 1, offset: 0 },
};

export type Ready = Pick<Asked, "question" | "answer" | "sources" | "marker">;

export interface Extras {
  guide: GuidePart[];
  questions: Ready[];
}

let loading: Promise<Extras> | null = null;

function load(): Promise<Extras> {
  loading ??= fetch(SAMPLE.extras)
    .then((response) => {
      if (!response.ok) throw new Error(`Sample guide: ${response.status}`);
      return response.json() as Promise<Extras>;
    })
    .catch((error: unknown) => {
      // It can be tried again next time.
      loading = null;
      throw error;
    });
  return loading;
}

/** The answered questions for a book. Only the sample has any. */
export async function readyQuestions(bookId: string): Promise<Ready[]> {
  return bookId === SAMPLE.id ? (await load()).questions : [];
}

/** Gives the sample its guide the first time it's opened, unless the reader has chosen for themselves. */
export async function prepareSample(bookId: string): Promise<void> {
  if (bookId !== SAMPLE.id) return;
  const book = await db.books.get(bookId);
  if (book?.lastReadAt === null && book.place.chapter === 0) {
    await db.books.update(bookId, { place: SAMPLE.start, marker: SAMPLE.start });
  }
  if (!book) return;
  const parts = await db.guide.where("bookId").equals(bookId).toArray();
  // One that came with an earlier version of the app is brought up to date, unless someone has carried on from it.
  const old = isReadyMade(parts) && parts.some((p) => !p.ties || p.version !== GUIDE_VERSION);
  if (!old && (parts.length > 0 || book.guideOn !== undefined)) return;
  const { guide } = await load();
  await db.transaction("rw", db.books, db.guide, async () => {
    if (!(await db.books.get(bookId))) return;
    if (old) await db.guide.bulkDelete(parts.map((p) => p.id));
    await db.guide.bulkPut(guide);
  });
}

/** Whether a guide is only what came with the sample. */
export const isReadyMade = (parts: GuidePart[]) => parts.length > 0 && parts.every((p) => p.id.startsWith("sample:"));
