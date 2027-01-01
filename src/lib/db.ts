import Dexie, { type EntityTable } from "dexie";
import { newId } from "./browser";
import { namedColors, namesToTags } from "./color-names";
import { dropDraftsOf } from "./drafts";
import { fingerprint } from "./hash";
import type { SyncState } from "./sync";
import { chapterLength } from "./text";
import type {
  Asked,
  Book,
  BookCover,
  Bookmark,
  BookText,
  Folder,
  Guess,
  GuidePart,
  Headline,
  NoteTag,
  HighlightTheme,
  Note,
  ParsedBook,
  PictureFile,
  Place,
  Profile,
  Tag,
  Tidy,
  Word,
} from "./types";

/**
 * A book's id. The same file gives the same id on every device. Chapter lengths tell
 * editions apart, which matters because notes point at exact characters.
 */
export function bookKey(book: Pick<Book, "title" | "author" | "chapterLengths">): string {
  return fingerprint(JSON.stringify([book.title, book.author, book.chapterLengths]));
}

/** Everything is kept in this browser. sync.ts copies some of it to the reader's account, if they have one. */
export class TaleLeafDB extends Dexie {
  books!: EntityTable<Book, "id">;
  texts!: EntityTable<BookText, "bookId">;
  covers!: EntityTable<BookCover, "bookId">;
  notes!: EntityTable<Note, "id">;
  guide!: EntityTable<GuidePart, "id">;
  asked!: EntityTable<Asked, "id">;
  tidy!: EntityTable<Tidy, "bookId">;
  bookmarks!: EntityTable<Bookmark, "id">;
  words!: EntityTable<Word, "id">;
  tags!: EntityTable<Tag, "id">;
  pictures!: EntityTable<PictureFile, "id">;
  themes!: EntityTable<HighlightTheme, "id">;
  folders!: EntityTable<Folder, "id">;
  headlines!: EntityTable<Headline, "id">;
  labels!: EntityTable<NoteTag, "id">;
  guesses!: EntityTable<Guess, "id">;
  profile!: EntityTable<Profile, "id">;
  synced!: EntityTable<SyncState, "key">;
  meta!: EntityTable<{ key: string; value: string | number }, "key">;

  constructor(name = "taleleaf") {
    super(name);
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
    this.version(8)
      .stores({ synced: "key, kind, dirty", meta: "key" })
      .upgrade(async (tx) => {
        // Books used to have a random id, different on every device.
        for (const book of await tx.table<Book>("books").toArray()) {
          const id = bookKey(book);
          if (id === book.id) continue;
          await tx.table("books").delete(book.id);
          await tx.table("books").put({ ...book, id });
          for (const name of ["texts", "covers", "tidy"]) {
            const found = await tx.table(name).get(book.id);
            if (!found) continue;
            await tx.table(name).delete(book.id);
            await tx.table(name).put({ ...found, bookId: id });
          }
          for (const name of ["notes", "guide", "asked"]) {
            await tx.table(name).where("bookId").equals(book.id).modify({ bookId: id });
          }
        }
      });
    this.version(9).stores({
      bookmarks: "id, bookId",
      words: "id, bookId",
      tags: "id",
      pictures: "id, bookId",
    });
    this.version(10).stores({ themes: "id", folders: "id, scope", headlines: "id, bookId", profile: "id" });
    this.version(11).stores({ labels: "id, bookId" });
    this.version(12).upgrade(async (tx) => {
      // Names that readers gave to highlight colours are tags now.
      const [themes, tags, labels] = await Promise.all([
        tx.table<HighlightTheme>("themes").toArray(),
        tx.table<Tag>("tags").toArray(),
        tx.table<NoteTag>("labels").toArray(),
      ]);
      const colors = namedColors(themes, tags);
      if (colors.length === 0) return;
      const now = Date.now();
      const made = namesToTags(colors, await tx.table<Note>("notes").toArray(), labels, now);
      await tx.table("labels").bulkPut(made.tags);
      await tx.table("notes").bulkPut(made.notes);
      // Another device that still has to do this then won't find them, and can't bring back a deleted tag.
      const named = (id: string) => colors.some((c) => c.id === id);
      for (const theme of themes) {
        if (!theme.inks.some((i) => named(i.id))) continue;
        const inks = theme.inks.map((i) => (named(i.id) ? { ...i, name: "" } : i));
        await tx.table("themes").put({ ...theme, inks, changedAt: now });
      }
      for (const tag of tags) if (named(tag.id)) await tx.table("tags").put({ ...tag, name: "", changedAt: now });
    });
    this.version(13).stores({ guesses: "id, bookId" });
  }

  /** The tables that hold anything about a book. */
  get aboutBooks() {
    const { books, texts, covers, notes, guide, asked, tidy, bookmarks, words, pictures, folders, headlines, labels, guesses } =
      this;
    return [books, texts, covers, notes, guide, asked, tidy, bookmarks, words, pictures, folders, headlines, labels, guesses];
  }

  /** Removes a book and everything about it. Call it inside a transaction. */
  async forget(bookId: string) {
    await this.books.delete(bookId);
    for (const table of [this.texts, this.covers, this.tidy]) await table.delete(bookId);
    for (const table of [
      this.notes,
      this.guide,
      this.asked,
      this.bookmarks,
      this.words,
      this.pictures,
      this.headlines,
      this.labels,
      this.guesses,
    ])
      await table.where("bookId").equals(bookId).delete();
    await this.folders.where("scope").anyOf(`${bookId}:people`, `${bookId}:places`).delete();
  }
}

export const db = new TaleLeafDB();

export async function addNote(note: Omit<Note, "id" | "createdAt">): Promise<Note> {
  const saved = { ...note, id: newId(), createdAt: Date.now() };
  await db.notes.add(saved);
  return saved;
}

/**
 * Saves a book and returns its id. If it's known already, only its file is added.
 * With an expected id, saves nothing and returns null if this is some other book.
 */
export async function addBook(parsed: ParsedBook): Promise<string>;
export async function addBook(parsed: ParsedBook, expected?: string): Promise<string | null>;
export async function addBook(parsed: ParsedBook, expected?: string): Promise<string | null> {
  const { title, author, cover, chapters, extras, images } = parsed;
  const chapterLengths = chapters.map(chapterLength);
  const id = bookKey({ title, author, chapterLengths });
  if (expected && id !== expected) return null;
  return db.transaction("rw", db.books, db.texts, db.covers, db.pictures, async () => {
    if (!(await db.books.get(id))) {
      const start = { chapter: 0, offset: 0 };
      await db.books.add({
        id,
        title,
        author,
        chapterLengths,
        place: start,
        marker: start,
        addedAt: Date.now(),
        lastReadAt: null,
      });
    }
    const text = await db.texts.get(id);
    // Adding the file again is how a book from before pictures were kept gets them.
    if (extras && !text?.extras) {
      await db.pictures.bulkPut(
        [...(images ?? [])].map(([name, image]) => ({ id: `${id}:${name}`, bookId: id, image })),
      );
      if (text) await db.texts.update(id, { extras });
    }
    if (!text) {
      await db.texts.add({ bookId: id, chapters, extras });
      if (cover) await db.covers.put({ bookId: id, image: cover });
    }
    return id;
  });
}

export async function saveReading(
  bookId: string,
  change: { place?: Place; marker?: Place },
  at = Date.now(),
): Promise<void> {
  await db.books.update(bookId, { ...change, lastReadAt: at });
}

/** Removes a book, with its notes and guide. Someone with an account loses them on every device. */
export async function removeBook(bookId: string): Promise<void> {
  dropDraftsOf(bookId);
  await db.transaction("rw", db.aboutBooks, () => db.forget(bookId));
}

/** Removes only a book's file, to save space. Its place, notes and guide stay. */
export async function removeFile(bookId: string): Promise<void> {
  await db.transaction("rw", db.texts, db.covers, db.pictures, async () => {
    await db.pictures.where("bookId").equals(bookId).delete();
    await db.texts.delete(bookId);
    await db.covers.delete(bookId);
  });
}
