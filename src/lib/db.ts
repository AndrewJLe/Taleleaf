import Dexie, { type EntityTable } from "dexie";
import { chapterLength } from "./text";
import type { Asked, Book, BookCover, BookText, GuidePart, Note, ParsedBook, Place, Tidy } from "./types";

/** Books live in this browser only. Accounts and sync come later. */
class TaleLeafDB extends Dexie {
  books!: EntityTable<Book, "id">;
  texts!: EntityTable<BookText, "bookId">;
  covers!: EntityTable<BookCover, "bookId">;
  notes!: EntityTable<Note, "id">;
  guide!: EntityTable<GuidePart, "id">;
  asked!: EntityTable<Asked, "id">;
  tidy!: EntityTable<Tidy, "bookId">;

  constructor() {
    super("taleleaf");
    this.version(1).stores({ books: "id, addedAt, lastReadAt", texts: "bookId" });
    this.version(2).stores({ notes: "id, bookId" });
    this.version(3).upgrade((tx) =>
      tx
        .table<Book>("books")
        .toCollection()
        .modify((book) => {
          book.marker = book.place;
        }),
    );
    this.version(4).stores({ guide: "id, bookId" });
    this.version(5).stores({ asked: "id, bookId" });
    this.version(6).stores({ tidy: "bookId" });
    this.version(7)
      .stores({ covers: "bookId" })
      .upgrade(async (tx) => {
        const books = await tx.table<Book & { cover?: Blob | null }>("books").toArray();
        for (const { cover, ...book } of books) {
          if (cover) await tx.table<BookCover>("covers").put({ bookId: book.id, image: cover });
          await tx.table<Book>("books").put(book);
        }
      });
  }
}

export const db = new TaleLeafDB();

export async function addNote(note: Omit<Note, "id" | "createdAt">): Promise<Note> {
  const saved = { ...note, id: crypto.randomUUID(), createdAt: Date.now() };
  await db.notes.add(saved);
  return saved;
}

/** Saves a book and returns its id. Adding the same book again returns the first copy. */
export async function addBook(parsed: ParsedBook): Promise<string> {
  const chapterLengths = parsed.chapters.map(chapterLength);
  return db.transaction("rw", db.books, db.texts, db.covers, async () => {
    const same = await db.books
      .filter(
        (b) =>
          b.title === parsed.title && b.author === parsed.author && b.chapterLengths.join() === chapterLengths.join(),
      )
      .first();
    if (same) return same.id;

    const id = crypto.randomUUID();
    await db.books.add({
      id,
      title: parsed.title,
      author: parsed.author,
      chapterLengths,
      place: { chapter: 0, offset: 0 },
      marker: { chapter: 0, offset: 0 },
      addedAt: Date.now(),
      lastReadAt: null,
    });
    await db.texts.add({ bookId: id, chapters: parsed.chapters });
    if (parsed.cover) await db.covers.add({ bookId: id, image: parsed.cover });
    return id;
  });
}

export async function saveReading(bookId: string, change: { place?: Place; marker?: Place }): Promise<void> {
  await db.books.update(bookId, { ...change, lastReadAt: Date.now() });
}

export async function removeBook(bookId: string): Promise<void> {
  await db.transaction("rw", [db.books, db.texts, db.covers, db.notes, db.guide, db.asked, db.tidy], async () => {
    await db.books.delete(bookId);
    await db.texts.delete(bookId);
    await db.covers.delete(bookId);
    await db.notes.where("bookId").equals(bookId).delete();
    await db.guide.where("bookId").equals(bookId).delete();
    await db.asked.where("bookId").equals(bookId).delete();
    await db.tidy.delete(bookId);
  });
}
