import { z } from "zod";
import { rivals } from "./chain";
import type { TaleLeafDB } from "./db";
import { BOOKS } from "./folders";
import { fingerprint } from "./hash";
import { later, samePlace } from "./marker";
import { chapterLength } from "./text";
import type {
  Asked,
  Book,
  Bookmark,
  BookText,
  Folder,
  Guess,
  GuidePart,
  Headline,
  HighlightTheme,
  Note,
  NoteTag,
  PictureFile,
  Profile,
  Tag,
  Tidy,
  Word,
} from "./types";

/**
 * Saves the whole library in one file, and adds what's in such a file to what's already on a device.
 *
 * Restoring only ever adds. Nothing the reader has written on this device is removed or replaced, and doing it twice
 * changes nothing the second time, so one that stopped halfway can be done again.
 *
 * The file is a line of text, an index, and then everything it lists, one after another. Only one book at a time has
 * to be in memory that way, which matters on a phone. The AI key, signing in and reading settings aren't kept in the
 * database, so they can't end up in here. The public profile's address is, and it's left out.
 */

const START = "TaleLeaf backup\n";
/** The index's length, in digits, and a line break. */
const DIGITS = 12;
const HEAD = START.length + DIGITS + 1;
/** Raise this when an older version of the app could no longer read the file. */
const VERSION = 1;

export const EXTENSION = "taleleaf";
export const isBackupName = (name: string) => name.toLowerCase().endsWith(`.${EXTENSION}`);

/** An error whose message is written for the reader and safe to show. */
export class BackupError extends Error {}

const number = z.number();
const text = z.string();
const place = z.looseObject({ chapter: number, offset: number });
const source = z.looseObject({ chapter: number, start: number, end: number, quote: text });
const tokens = z.looseObject({ input: number, output: number });
const ofBook = { id: text, bookId: text };

/** What each thing has to have. The rest is kept as it is, since a newer version of the app may have added to it. */
const SHAPES = {
  books: z.looseObject({
    id: text,
    title: text,
    author: text,
    chapterLengths: z.array(number),
    place,
    marker: place,
    addedAt: number,
    lastReadAt: number.nullable(),
  }),
  notes: z.looseObject({ ...ofBook, ...source.shape, text, createdAt: number, more: z.array(source).optional() }),
  guide: z.looseObject({
    ...ofBook,
    index: number,
    chapter: number,
    start: number,
    end: number,
    entries: z.array(z.looseObject({ id: text, names: z.array(z.unknown()), facts: z.array(z.unknown()) })),
    merges: z.array(z.unknown()),
    summary: text,
    tokens,
  }),
  asked: z.looseObject({
    ...ofBook,
    question: text,
    about: text,
    answer: text,
    sources: z.array(source),
    marker: place,
    createdAt: number,
    tokens,
  }),
  tidy: z.looseObject({ bookId: text, suggestions: z.array(z.unknown()), refused: z.array(text) }),
  bookmarks: z.looseObject({ ...ofBook, ...place.shape, quote: text, createdAt: number }),
  words: z.looseObject({ ...ofBook, word: text, meaning: text, sentence: text, chapter: number, createdAt: number }),
  headlines: z.looseObject({ ...ofBook, kind: text, name: text, text, changedAt: number }),
  labels: z.looseObject({ ...ofBook, name: text, shade: z.array(number).length(3), changedAt: number }),
  guesses: z.looseObject({ ...ofBook, ...place.shape, text, createdAt: number, changedAt: number }),
  folders: z.looseObject({ id: text, scope: text, name: text, rank: number, items: z.array(text), changedAt: number }),
  themes: z.looseObject({
    id: text,
    name: text,
    inks: z.array(z.looseObject({ id: text, name: text, shade: z.array(number).length(3).optional() })),
    changedAt: number,
  }),
  tags: z.looseObject({ id: text, name: text, on: z.boolean(), changedAt: number }),
  profile: z.looseObject({ id: z.literal("me"), changedAt: number }),
};
type Name = keyof typeof SHAPES;
const NAMES = Object.keys(SHAPES) as Name[];

/** Every table that isn't a book's file, and that isn't only about syncing. */
interface Library extends Record<Name, unknown[]> {
  books: Book[];
  notes: Note[];
  guide: GuidePart[];
  asked: Asked[];
  tidy: Tidy[];
  bookmarks: Bookmark[];
  words: Word[];
  headlines: Headline[];
  labels: NoteTag[];
  guesses: Guess[];
  folders: Folder[];
  themes: HighlightTheme[];
  tags: Tag[];
  profile: Profile[];
}

const CHAPTERS = z.array(
  z.looseObject({
    title: text,
    blocks: z.array(z.looseObject({ kind: text, text, marks: z.array(z.unknown()) })),
  }),
);

const size = z.number().int().nonnegative();
const picture = z.object({ id: text, size, type: text });
const INDEX = z.object({
  version: number,
  savedAt: number,
  library: size,
  /** Books whose files were on the device, in the order they're in here. */
  files: z.array(
    z.object({ bookId: text, text: size, cover: picture.omit({ id: true }).nullable(), pictures: z.array(picture) }),
  ),
});
type Index = z.infer<typeof INDEX>;

export interface Progress {
  done: number;
  total: number;
}

export interface Saved {
  file: Blob;
  books: number;
  notes: number;
  /** Books that only have their notes and guide here, because their files are on another device. */
  withoutFile: number;
}

export async function makeBackup(
  db: TaleLeafDB,
  onProgress?: (progress: Progress) => void,
  now = Date.now(),
): Promise<Saved> {
  const library = (await db.transaction("r", NAMES.map((n) => db.table(n)), async () =>
    Object.fromEntries(await Promise.all(NAMES.map(async (n) => [n, await db.table(n).toArray()]))),
  )) as Library;
  library.profile = library.profile.map(({ handle: _, ...rest }) => rest);

  const first = new Blob([JSON.stringify(library)]);
  const pieces = [first];
  const index: Index = { version: VERSION, savedAt: now, library: first.size, files: [] };
  for (const [i, { id }] of library.books.entries()) {
    onProgress?.({ done: i, total: library.books.length });
    const [words, cover, pictures] = await db.transaction("r", db.texts, db.covers, db.pictures, () =>
      Promise.all([db.texts.get(id), db.covers.get(id), db.pictures.where("bookId").equals(id).toArray()]),
    );
    if (!words) continue;
    const written = new Blob([JSON.stringify(words)]);
    const images = [...(cover ? [cover.image] : []), ...pictures.map((p) => p.image)];
    // Copied, so that a picture that can't be read is found out now and not while the file is being saved.
    pieces.push(new Blob([written, ...(await Promise.all(images.map((image) => image.arrayBuffer())))]));
    index.files.push({
      bookId: id,
      text: written.size,
      cover: cover ? { size: cover.image.size, type: cover.image.type } : null,
      pictures: pictures.map((p) => ({ id: p.id, size: p.image.size, type: p.image.type })),
    });
  }
  const list = new Blob([JSON.stringify(index)]);
  return {
    file: new Blob([START, String(list.size).padStart(DIGITS, "0"), "\n", list, ...pieces], {
      type: "application/octet-stream",
    }),
    books: library.books.length,
    notes: library.notes.length,
    withoutFile: library.books.length - index.files.length,
  };
}

export interface Backup {
  savedAt: number;
  library: Library;
  /** Reads one book's file. Null if it isn't in here, or can't be used. */
  read(book: Book): Promise<BookFile | null>;
  has(bookId: string): boolean;
  /** Things that were damaged, and are left out. */
  damaged: number;
}

interface BookFile {
  text: BookText;
  cover: Blob | null;
  pictures: PictureFile[];
}

const NOT_ONE = "That isn’t a TaleLeaf backup. Look for a file whose name ends in “.taleleaf”.";
const CUT_SHORT =
  "Part of that backup is missing. It may not have finished downloading or copying, so try getting the file again.";
const BROKEN = "That backup is damaged and can’t be read. If you have another one, try that.";

/** Opens a backup and checks it, without changing anything. */
export async function openBackup(file: Blob): Promise<Backup> {
  const head = await file.slice(0, HEAD).text();
  if (!head.startsWith(START)) throw new BackupError(NOT_ONE);
  const length = Number(head.slice(START.length));
  if (!Number.isInteger(length)) throw new BackupError(BROKEN);
  if (file.size < HEAD + length) throw new BackupError(CUT_SHORT);

  const raw = await json(file.slice(HEAD, HEAD + length));
  // Looked at first, since the rest could be anything in a later version.
  if (Number((raw as Partial<Index> | null)?.version) > VERSION)
    throw new BackupError("That backup was made by a newer version of TaleLeaf. Reload this page, then try again.");
  const index = INDEX.safeParse(raw).data;
  if (!index) throw new BackupError(BROKEN);

  let at = HEAD + length;
  const next = (size: number) => file.slice(at, (at += size));
  const first = next(index.library);
  const files = new Map(
    index.files.map((f) => [
      f.bookId,
      {
        text: next(f.text),
        cover: f.cover && { ...f.cover, data: next(f.cover.size) },
        pictures: f.pictures.map((p) => ({ ...p, data: next(p.size) })),
      },
    ]),
  );
  if (file.size < at) throw new BackupError(CUT_SHORT);

  const all = (await json(first)) as Partial<Record<Name, unknown>> | null;
  if (!all || !Array.isArray(all.books)) throw new BackupError(BROKEN);
  let damaged = 0;
  const library = Object.fromEntries(
    NAMES.map((name) => {
      const items: unknown[] = Array.isArray(all[name]) ? all[name] : [];
      const good = items.filter((item) => SHAPES[name].safeParse(item).success);
      damaged += items.length - good.length;
      return [name, good];
    }),
  ) as unknown as Library;

  return {
    savedAt: index.savedAt,
    library,
    damaged,
    has: (bookId) => files.has(bookId),
    async read(book) {
      const found = files.get(book.id);
      if (!found) return null;
      const words = (await json(found.text)) as BookText | null;
      const chapters = CHAPTERS.safeParse(words?.chapters);
      // Notes point at exact characters, so words that don't fit the book are worse than none.
      if (!words || !chapters.success || words.chapters.map(chapterLength).join() !== book.chapterLengths.join())
        return null;
      // Copied, as some browsers can't keep a piece of a file once the file is gone.
      const image = async ({ data, type }: { data: Blob; type: string }) =>
        new Blob([await data.arrayBuffer()], { type: type.startsWith("image/") ? type : "" });
      return {
        text: { ...words, bookId: book.id },
        cover: found.cover && (await image(found.cover)),
        pictures: await Promise.all(
          found.pictures
            .filter((p) => p.id.startsWith(`${book.id}:`))
            .map(async (p) => ({ id: p.id, bookId: book.id, image: await image(p) })),
        ),
      };
    },
  };
}

async function json(piece: Blob): Promise<unknown> {
  try {
    return JSON.parse(await piece.text());
  } catch (error) {
    // Not being able to read the file at all is something else.
    if (error instanceof SyntaxError) return null;
    throw error;
  }
}

/** What restoring would do. */
export interface Plan {
  newBooks: number;
  /** Books that are here already. */
  knownBooks: number;
  /** Books here without their file, which the backup has. */
  newFiles: number;
  newNotes: number;
  /** Notes that say something else here. Both are kept. */
  bothNotes: number;
  /** Books that have been read further in the backup than here. */
  further: Book[];
}

export async function planRestore(db: TaleLeafDB, { library, has }: Backup): Promise<Plan> {
  const mine = new Map((await db.books.toArray()).map((b) => [b.id, b]));
  const files = new Set(await db.texts.toCollection().primaryKeys());
  const notes = new Map((await db.notes.toArray()).map((n) => [n.id, n]));
  const known = library.books.filter((b) => mine.has(b.id));
  const wanted = notesToAdd(library.notes.filter(inBooks(library.books)), notes);
  const both = wanted.filter((n) => !library.notes.some((o) => o.id === n.id)).length;
  return {
    newBooks: library.books.length - known.length,
    knownBooks: known.length,
    newFiles: known.filter((b) => !files.has(b.id) && has(b.id)).length,
    newNotes: wanted.length - both,
    bothNotes: both,
    further: known.filter((b) => isFurther(mine.get(b.id)!, b)),
  };
}

const inBooks = (books: Book[]) => {
  const ids = new Set(books.map((b) => b.id));
  return ({ bookId }: { bookId: string }) => ids.has(bookId);
};

/** Whether a backup's copy of a book has been read further. One that's never been opened here has no place to lose. */
const isFurther = (mine: Book, theirs: Book) =>
  mine.lastReadAt !== null &&
  !samePlace(mine.marker, theirs.marker) &&
  later(theirs.marker, mine.marker) === theirs.marker;

/** The notes that aren't here yet. One that says something else here is added beside it, always with the same id. */
function notesToAdd(theirs: Note[], mine: Map<string, Note>): Note[] {
  return theirs.flatMap((note) => {
    const here = mine.get(note.id);
    if (!here) return [note];
    if (!note.text.trim() || here.text.includes(note.text.trim())) return [];
    const id = `${note.id}-${fingerprint(note.text)}`;
    return mine.has(id) ? [] : [{ ...note, id }];
  });
}

/** This device's copy of a book, with whatever only the backup has filled in. */
function fillIn(mine: Book, theirs: Book, goFurther: boolean): Book {
  const { place, marker, lastReadAt, finished, ...rest } = theirs;
  const own = Object.fromEntries(Object.entries(mine).filter(([, value]) => value !== undefined)) as unknown as Book;
  const book = { ...rest, ...own };
  if (mine.lastReadAt !== null && !(goFurther && isFurther(mine, theirs))) return book;
  return {
    ...book,
    place,
    marker,
    // An open book and the account only take in a place with a later time than the one they have.
    lastReadAt: mine.lastReadAt === null ? lastReadAt : Math.max(lastReadAt ?? 0, mine.lastReadAt + 1),
    ...(finished !== undefined && mine.finished === undefined && { finished }),
  };
}

export interface Restored {
  books: number;
  notes: number;
  /** Things in the backup that couldn't be used. */
  damaged: number;
}

/** Adds what's in a backup. Each book is added whole or not at all, so if there's no room for one, the others stay. */
export async function restoreBackup(
  db: TaleLeafDB,
  backup: Backup,
  { goFurther }: { goFurther: boolean },
  onProgress?: (progress: Progress) => void,
): Promise<Restored> {
  const { library } = backup;
  const result: Restored = { books: 0, notes: 0, damaged: backup.damaged };
  await restoreShared(db, library);
  for (const [i, book] of library.books.entries()) {
    onProgress?.({ done: i, total: library.books.length });
    const here = await db.texts.get(book.id);
    // A book from before pictures were kept gets them, as it does when its file is added again.
    const file = here?.extras ? null : await backup.read(book);
    if (!file && !here && backup.has(book.id)) result.damaged++;
    const added = await restoreBook(db, library, book, file, goFurther);
    if (added.isNew) result.books++;
    result.notes += added.notes;
  }
  return result;
}

/** Whatever isn't about one book. */
async function restoreShared(db: TaleLeafDB, library: Library): Promise<void> {
  await db.transaction("rw", [db.books, db.folders, db.themes, db.tags, db.profile], async () => {
    const mine = new Set(await db.books.toCollection().primaryKeys());
    const fresh = new Set(library.books.map((b) => b.id).filter((id) => !mine.has(id)));
    for (const folder of library.folders.filter((f) => f.scope === BOOKS)) {
      const here = await db.folders.get(folder.id);
      const items = here && folder.items.filter((id) => fresh.has(id) && !here.items.includes(id));
      if (!here) await db.folders.add(folder);
      else if (items!.length > 0)
        await db.folders.update(here.id, { items: [...here.items, ...items!], changedAt: Date.now() });
    }
    await addMissing(db, "themes", library.themes);
    await addMissing(db, "tags", library.tags);
    const [theirs] = library.profile;
    const profile = await db.profile.get("me");
    // Someone's public page only changes when they change it themselves.
    if (theirs && !profile?.handle) {
      const { handle: _, ...rest } = theirs;
      const filled: Profile = { ...rest, ...profile };
      if (JSON.stringify(filled) !== JSON.stringify(profile))
        await db.profile.put({ ...filled, changedAt: Math.max(theirs.changedAt, profile?.changedAt ?? 0) });
    }
  });
}

async function addMissing(db: TaleLeafDB, name: Name, items: { id: string }[]): Promise<void> {
  const here = await db.table(name).bulkGet(items.map((i) => i.id));
  await db.table(name).bulkPut(items.filter((_, i) => !here[i]));
}

function restoreBook(db: TaleLeafDB, library: Library, book: Book, file: BookFile | null, goFurther: boolean) {
  const about = <T extends { bookId: string }>(items: T[]) => items.filter((i) => i.bookId === book.id);
  return db.transaction("rw", db.aboutBooks, async () => {
    const mine = await db.books.get(book.id);
    await db.books.put(mine ? fillIn(mine, book, goFurther) : book);

    if (file) {
      const words = await db.texts.get(book.id);
      if (!words?.extras && file.text.extras) await db.pictures.bulkPut(file.pictures);
      if (!words) await db.texts.add(file.text);
      else if (!words.extras && file.text.extras) await db.texts.update(book.id, { extras: file.text.extras });
      if (!words && file.cover) await db.covers.put({ bookId: book.id, image: file.cover });
    }

    // Two tags with the same name couldn't be told apart, so notes get the one that's here.
    const labels = await db.labels.where("bookId").equals(book.id).toArray();
    const instead = new Map<string, string>();
    for (const label of about(library.labels)) {
      if (labels.some((l) => l.id === label.id)) continue;
      const same = labels.find((l) => l.name.toLowerCase() === label.name.toLowerCase());
      if (same) instead.set(label.id, same.id);
      else await db.labels.add(label);
    }

    const notes = new Map((await db.notes.where("bookId").equals(book.id).toArray()).map((n) => [n.id, n]));
    const added = notesToAdd(about(library.notes), notes).map((note) =>
      note.tags ? { ...note, tags: [...new Set(note.tags.map((id) => instead.get(id) ?? id))] } : note,
    );
    await db.notes.bulkAdd(added);

    await addMissing(db, "asked", about(library.asked));
    await addMissing(db, "bookmarks", about(library.bookmarks));
    await addMissing(db, "words", about(library.words));
    await addMissing(db, "headlines", about(library.headlines));
    await addMissing(db, "guesses", about(library.guesses));
    const scopes = [`${book.id}:people`, `${book.id}:places`];
    await addMissing(db, "folders", library.folders.filter((f) => scopes.includes(f.scope)));
    const [tidy] = about(library.tidy);
    if (tidy && !(await db.tidy.get(book.id))) await db.tidy.add(tidy);

    // Parts of two guides can't be mixed. As when syncing, the one that has got further is kept.
    await addMissing(db, "guide", about(library.guide));
    const versions = new Map<number, GuidePart[]>();
    for (const part of await db.guide.where("bookId").equals(book.id).toArray())
      versions.set(part.version ?? 1, [...(versions.get(part.version ?? 1) ?? []), part]);
    for (const parts of versions.values()) await db.guide.bulkDelete(rivals(parts).map((p) => p.id));

    return { isNew: !mine, notes: added.length };
  });
}
