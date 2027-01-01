// @vitest-environment node
import "fake-indexeddb/auto";
import { beforeEach, expect, it } from "vitest";
import { type Backup, makeBackup, openBackup, planRestore, restoreBackup } from "@/lib/backup";
import { bookKey, TaleLeafDB } from "@/lib/db";
import { scan, sync } from "@/lib/sync";
import type { Book, Chapter, GuidePart, Note } from "@/lib/types";

const chapters: Chapter[] = [
  { title: "1", blocks: [{ kind: "paragraph", text: "“Où est-il?” 🍂 \ud83c", marks: [] }] },
  { title: "2", blocks: [{ kind: "paragraph", text: "0123456789", marks: [] }] },
];
const about = { title: "T", author: "A", chapterLengths: [17, 10] };
const id = bookKey(about);
const at = (chapter: number, offset: number) => ({ chapter, offset });
const book = (over: Partial<Book> = {}): Book => ({
  ...about,
  id,
  place: at(1, 5),
  marker: at(1, 5),
  addedAt: 1,
  lastReadAt: 500,
  ...over,
});
const note = (name: string, over: Partial<Note> = {}): Note => ({
  id: name,
  bookId: id,
  chapter: 0,
  start: 0,
  end: 3,
  quote: "“Où",
  text: name,
  createdAt: 1000,
  ...over,
});
const part = (name: string, index: number, prev: string | null): GuidePart => ({
  id: name,
  prev,
  version: 2,
  bookId: id,
  index,
  chapter: 0,
  start: index,
  end: index + 1,
  entries: [],
  merges: [],
  summary: name,
  tokens: { input: 1, output: 1 },
});

let count = 0;
let old: TaleLeafDB;
let here: TaleLeafDB;
beforeEach(async () => {
  old = new TaleLeafDB(`old${++count}`);
  here = new TaleLeafDB(`here${count}`);
  await old.books.add(book({ favorite: true }));
  await old.texts.add({ bookId: id, chapters, extras: { pictures: [], footnotes: [] } });
  await old.covers.add({ bookId: id, image: new Blob(["cover"], { type: "image/jpeg" }) });
  await old.pictures.add({ id: `${id}:a.png`, bookId: id, image: new Blob(["picture"], { type: "image/png" }) });
  await old.notes.bulkAdd([note("one", { tags: ["t1"] }), note("two")]);
  await old.guide.bulkAdd([part("a", 0, null), part("b", 1, "a")]);
  await old.labels.add({ id: "t1", bookId: id, name: "Clue", shade: [1, 2, 3], changedAt: 1 });
  await old.guesses.add({ id: "g", bookId: id, ...at(0, 3), text: "The butler", createdAt: 1, changedAt: 1 });
  await old.folders.add({ id: "f", scope: "books", name: "Fall", rank: 1, items: [id], changedAt: 1 });
  await old.themes.add({ id: "mine", name: "Mine", inks: [], changedAt: 1 });
});

const saved = async (db = old) => openBackup((await makeBackup(db)).file);
const restore = (backup: Backup, goFurther = true) => restoreBackup(here, backup, { goFurther });
const everything = async (db: TaleLeafDB) =>
  Object.fromEntries(
    await Promise.all(
      db.tables
        .filter((t) => !["covers", "pictures"].includes(t.name))
        .map(async (t) => [t.name, await t.toArray()] as const),
    ),
  );

it("brings a whole library back to an empty browser", async () => {
  const backup = await saved();
  expect(await planRestore(here, backup)).toMatchObject({ newBooks: 1, knownBooks: 0, newNotes: 2, further: [] });
  expect(await restore(backup)).toEqual({ books: 1, notes: 2, damaged: 0 });
  expect(await everything(here)).toEqual(await everything(old));
  const cover = (await here.covers.get(id))!.image;
  expect([cover.type, await cover.text()]).toEqual(["image/jpeg", "cover"]);
  const picture = (await here.pictures.get(`${id}:a.png`))!.image;
  expect([picture.type, await picture.text()]).toEqual(["image/png", "picture"]);
});

it("changes nothing the second time", async () => {
  await here.books.add(book({ lastReadAt: 900 }));
  await here.notes.add(note("one", { text: "Something else" }));
  const backup = await saved();
  await restore(backup);
  const first = await everything(here);
  expect(await planRestore(here, backup)).toMatchObject({ newBooks: 0, newNotes: 0, bothNotes: 0, further: [] });
  expect(await restore(backup)).toEqual({ books: 0, notes: 0, damaged: 0 });
  expect(await everything(here)).toEqual(first);
});

it("never holds what syncing knows, or the address of a public page", async () => {
  await old.meta.put({ key: "owner", value: "SECRET-owner" });
  await old.synced.put({ key: "SECRET", kind: "note", id: "x", hash: "", changedAt: 1, dirty: 0 });
  await old.profile.put({ id: "me", name: "Ada", handle: "SECRET-handle", changedAt: 1 });
  const { file } = await makeBackup(old);
  const text = await file.text();
  expect(text).toContain("Ada");
  expect(text).not.toContain("SECRET");
});

it("knows about every table, so that a new one is either saved or left out on purpose", async () => {
  const { library } = await saved();
  const files = ["texts", "covers", "pictures"];
  const syncing = ["synced", "meta"];
  expect([...Object.keys(library), ...files, ...syncing].sort()).toEqual(old.tables.map((t) => t.name).sort());
});

it("keeps what was written here, and both versions of a note that differs", async () => {
  await here.books.add(book());
  await here.notes.bulkAdd([note("one", { text: "Rewritten here" }), note("two", { text: "two, and more" }), note("new")]);
  const backup = await saved();
  expect(await planRestore(here, backup)).toMatchObject({ newNotes: 0, bothNotes: 1 });
  await restore(backup);
  const texts = (await here.notes.toArray()).map((n) => n.text).sort();
  expect(texts).toEqual(["Rewritten here", "new", "one", "two, and more"]);
});

it("puts a note's tag together with one of the same name", async () => {
  await here.books.add(book());
  await here.labels.add({ id: "t9", bookId: id, name: "clue", shade: [9, 9, 9], changedAt: 2 });
  await restore(await saved());
  expect(await here.labels.toCollection().primaryKeys()).toEqual(["t9"]);
  expect((await here.notes.get("one"))?.tags).toEqual(["t9"]);
});

it("takes the backup's place if it's further on, unless the reader says no", async () => {
  const mine = book({ place: at(0, 2), marker: at(0, 2), lastReadAt: 900, look: { title: "Mine" } });
  await here.books.add(mine);
  const backup = await saved();
  expect((await planRestore(here, backup)).further.map((b) => b.id)).toEqual([id]);
  await restore(backup, false);
  expect(await here.books.get(id)).toEqual({ ...mine, favorite: true });
  await restore(backup, true);
  expect(await here.books.get(id)).toMatchObject({ marker: at(1, 5), lastReadAt: 901, look: { title: "Mine" } });
});

it("never goes back to an earlier place", async () => {
  await here.books.add(book({ place: at(1, 9), marker: at(1, 9), lastReadAt: 400 }));
  await restore(await saved());
  expect(await here.books.get(id)).toMatchObject({ marker: at(1, 9), lastReadAt: 400 });
});

it("takes the backup's place in a book that was only just added again", async () => {
  await here.books.add(book({ place: at(0, 0), marker: at(0, 0), lastReadAt: null }));
  const backup = await saved();
  expect((await planRestore(here, backup)).further).toEqual([]);
  await restore(backup, false);
  expect(await here.books.get(id)).toMatchObject({ marker: at(1, 5), lastReadAt: 500 });
});

it("keeps the guide that has got further, and never a mix", async () => {
  await here.books.add(book());
  await here.guide.add(part("x", 0, null));
  await restore(await saved());
  expect(await here.guide.toCollection().primaryKeys()).toEqual(["a", "b"]);
  await here.guide.clear();
  await here.guide.bulkAdd([part("x", 0, null), part("y", 1, "x"), part("z", 2, "y")]);
  await restore(await saved());
  expect(await here.guide.toCollection().primaryKeys()).toEqual(["x", "y", "z"]);
});

it("leaves a public profile alone", async () => {
  await old.profile.put({ id: "me", name: "Old", hidden: ["next"], changedAt: 1 });
  const mine = { id: "me" as const, handle: "ada-12345678", changedAt: 5 };
  await here.profile.put(mine);
  await restore(await saved());
  expect(await here.profile.get("me")).toEqual(mine);
  await here.profile.clear();
  await restore(await saved());
  expect(await here.profile.get("me")).toMatchObject({ name: "Old" });
});

it("saves the notes of a book whose file is elsewhere, and doesn't lose a file that's here", async () => {
  await old.texts.clear();
  const made = await makeBackup(old);
  expect(made.withoutFile).toBe(1);
  await here.books.add(book());
  await here.texts.add({ bookId: id, chapters });
  expect((await restore(await openBackup(made.file))).damaged).toBe(0);
  expect(await here.texts.get(id)).toEqual({ bookId: id, chapters });
  expect(await here.notes.count()).toBe(2);
});

it("turns down what isn't a whole backup, and changes nothing", async () => {
  const { file } = await makeBackup(old);
  await expect(openBackup(new Blob(["PK\u0003\u0004 an EPUB, say"]))).rejects.toThrow("isn’t a TaleLeaf backup");
  await expect(openBackup(new Blob([]))).rejects.toThrow("isn’t a TaleLeaf backup");
  for (const size of [20, 60, file.size - 1])
    await expect(openBackup(file.slice(0, size))).rejects.toThrow(/missing|damaged/);
  const newer = (await file.text()).replace('"version":1', '"version":9');
  await expect(openBackup(new Blob([newer]))).rejects.toThrow("newer version");
});

it("leaves out what's damaged and restores the rest", async () => {
  await old.notes.add({ ...note("bad"), text: null as unknown as string });
  await old.texts.put({ bookId: id, chapters: chapters.slice(1) });
  expect(await restore(await saved())).toEqual({ books: 1, notes: 2, damaged: 2 });
  expect(await here.texts.count()).toBe(0);
});

it("adds each book whole or not at all, and can carry on", async () => {
  const other = { ...book(), title: "U", id: bookKey({ ...about, title: "U" }) };
  await old.books.add(other);
  await old.notes.add({ ...note("three"), bookId: other.id });
  const backup = await saved();
  const full = (_: unknown, n: Note) => {
    if (n.id === "three") throw new DOMException("No room", "QuotaExceededError");
  };
  here.notes.hook("creating", full);
  await expect(restore(backup)).rejects.toThrow();
  expect(await here.books.where("id").equals(other.id).count()).toBe(0);
  here.notes.hook("creating").unsubscribe(full);
  await restore(backup);
  expect(await here.books.count()).toBe(2);
  expect(await here.notes.count()).toBe(3);
});

it("sends what was restored to the account, even what had been deleted there", async () => {
  const rows = new Map<string, Record<string, unknown>>();
  let seq = 0;
  const remote = {
    pull: async (after: number) => [...rows.values()].filter((r) => (r.seq as number) > after) as never,
    books: async (ids: string[]) =>
      [...rows.values()].filter((r) => r.kind === "book" && ids.includes(r.id as string)) as never,
    push: async (sent: { kind: string; id: string; changed_at: number }[]) =>
      sent.filter((r) => {
        const had = rows.get(`${r.kind}:${r.id}`);
        if (had && r.changed_at <= (had.changed_at as number)) return false;
        rows.set(`${r.kind}:${r.id}`, { ...r, seq: ++seq });
        return true;
      }) as never,
  };
  const backup = await saved();
  await restore(backup);
  await sync(here, remote);
  await here.notes.delete("one");
  await sync(here, remote);
  expect(rows.get("note:one")?.data).toBeNull();
  await restore(backup);
  await scan(here);
  await sync(here, remote);
  expect(rows.get("note:one")?.data).toMatchObject({ text: "one" });
  expect(await here.notes.get("one")).toBeDefined();
});
