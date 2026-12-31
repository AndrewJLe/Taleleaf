import "fake-indexeddb/auto";
import { readFile } from "node:fs/promises";
import { beforeEach, describe, expect, it } from "vitest";
import {
  authorOf,
  coverColor,
  findBooks,
  percentRead,
  progressLabel,
  readNext,
  sortBooks,
  stateOf,
  titleOf,
} from "@/lib/books";
import { db, removeBook } from "@/lib/db";
import { parseEpub } from "@/lib/epub";
import { addFolder, BOOKS, castScope, fileBook, moved, orderFolders, renameFolder } from "@/lib/folders";
import { guideAt, mentions, savedName } from "@/lib/guide";
import { saveHeadline, saveLeaf, saveName, withHeadlines } from "@/lib/headlines";
import { lastEvent, lastWords } from "@/lib/last-time";
import { inMyOrder, pin, pinnedFirst } from "@/lib/note-order";
import { newHandle, publicProfile, readPublic } from "@/lib/public-profile";
import { type Extras, SAMPLE } from "@/lib/sample";
import { brightness, contrast, paint } from "@/lib/shade";
import { firstMention, inFolders, tell } from "@/lib/story";
import { chapterLength, chapterText } from "@/lib/text";
import {
  addInk,
  allThemes,
  changeInk,
  copyTheme,
  deleteTheme,
  inksOf,
  labelIn,
  renameTheme,
  resetTheme,
  themeFor,
  themeStyles,
  undeleteTheme,
} from "@/lib/themes";
import type { Book, HighlightTheme, Note } from "@/lib/types";

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
});

const book = (id: string, over: Partial<Book> = {}): Book => ({
  id,
  title: id,
  author: "",
  chapterLengths: [100, 100],
  place: { chapter: 0, offset: 0 },
  marker: { chapter: 0, offset: 0 },
  addedAt: 1,
  lastReadAt: null,
  ...over,
});

describe("highlight themes", () => {
  const now = async () => allThemes(await db.themes.toArray());
  const get = async (id: string) => (await now()).find((t) => t.id === id)!;

  it("can always be read, whatever colour is picked, on light pages and dark", () => {
    const ink = { "#17231e": brightness([155, 21, 11]), "#ffffff": 1, "#000000": 0 } as Record<string, number>;
    for (let h = 0; h < 360; h += 15)
      for (let s = 0; s <= 95; s += 19)
        for (let l = 12; l <= 100; l += 4)
          for (const night of [false, true]) {
            const look = paint([h, s, l], night);
            expect(contrast(brightness(look.mark), ink[look.ink]!), `${h} ${s} ${l} ${night}`).toBeGreaterThan(4.49);
          }
  });

  it("copies, renames, deletes and brings back a theme without losing its colours", async () => {
    const id = await copyTheme(await get("fall"), "Mystery notes");
    const first = (await get(id)).inks[0]!;
    // Two changes at once, both made from the same old copy.
    const old = await get(id);
    await Promise.all([changeInk(old, first.id, { shade: [210, 80, 60] }), addInk(old), renameTheme(old, "Whodunit")]);
    const theme = await get(id);
    expect([theme.name, theme.inks[0]!.shade, theme.inks.length]).toEqual(["Whodunit", [210, 80, 60], 6]);
    expect(themeFor(await now(), id).id).toBe(id);
    await deleteTheme(theme);
    // Books fall back to the usual theme, but highlights keep their colour.
    expect(themeFor(await now(), id).id).toBe("classic");
    expect(themeFor(await now(), id, "forest").id).toBe("forest");
    expect(labelIn(await now(), first.id)).toBe("Blue");
    expect(themeStyles(await now())).toContain(`[data-color="${first.id}"]`);
    await undeleteTheme(theme);
    expect(themeFor(await now(), id).id).toBe(id);
  });

  it("puts TaleLeaf's own themes back, keeping colours that are in use", async () => {
    const added = await addInk(await get("forest"));
    await changeInk(await get("forest"), "forest.fern", { shade: [1, 90, 60] });
    await changeInk(await get("forest"), "forest.moss", { gone: true });
    expect(inksOf(await get("forest")).map((i) => labelIn([], i.id))).toContain("Birch");
    expect(labelIn(await now(), "forest.fern")).toBe("Red");
    expect(inksOf(await get("forest"))).toHaveLength(5);
    await resetTheme(await get("forest"));
    expect(inksOf(await get("forest")).map((i) => i.name)).toEqual(["Fern", "Moss", "Birch", "Bark", "Night"]);
    expect(themeStyles(await now())).toContain(added);
  });

  it("never lets an id or a colour from elsewhere into the style sheet", () => {
    const bad = { id: "x", name: "x", changedAt: 1 };
    const theme = {
      ...bad,
      inks: [
        { id: 'a"]{}body{display:none', name: "", shade: [1, 1, 1] },
        { id: "ok", name: "", shade: ["1);}", 1, 1] },
      ],
    } as unknown as HighlightTheme;
    expect(themeStyles([theme])).toBe("");
  });
});

describe("folders", () => {
  it("keep people in one at a time, and in the order they're put", () => {
    const folder = (id: string, items: string[]) => ({ id, scope: "", name: id, rank: 0, items, changedAt: 0 });
    const folders = [folder("a", ["Holmes", "Watson"]), folder("b", ["Dr. Mortimer"])];
    expect(moved(folders, "a", ["James Mortimer", "Dr. Mortimer"], ["Watson"])).toEqual([
      { id: "a", items: ["Holmes", "James Mortimer", "Watson"] },
      { id: "b", items: [] },
    ]);
    expect(moved(folders, null, ["Watson"])).toEqual([{ id: "a", items: ["Holmes"] }]);
    expect(moved(folders, "a", ["Watson"])).toEqual([]);
  });

  it("hold books in several at once, and go with a deleted book only if they were about it", async () => {
    await db.books.add(book("one"));
    const a = await addFolder(BOOKS, " Mysteries ");
    const b = await addFolder(BOOKS, "Book club", ["one"]);
    await addFolder(castScope("one", "people"), "Suspects", ["Barrymore"]);
    await addFolder(castScope("two", "places"), "London");
    await fileBook(a.id, "one", true);
    await fileBook(b.id, "one", false);
    await renameFolder(b.id, "  ");
    await orderFolders([b.id, a.id]);
    const saved = (await db.folders.where("scope").equals(BOOKS).toArray()).sort((x, y) => x.rank - y.rank);
    expect(saved.map((f) => [f.name, f.items])).toEqual([
      ["Book club", []],
      ["Mysteries", ["one"]],
    ]);
    await removeBook("one");
    expect((await db.folders.toArray()).map((f) => f.name).sort()).toEqual(["Book club", "London", "Mysteries"]);
  });
});

describe("pinned notes", () => {
  const note = (id: string, start: number, over: Partial<Note> = {}): Note => ({
    ...{ id, bookId: "b", chapter: 0, start, end: start, quote: "", text: id, createdAt: 0 },
    ...over,
  });
  const order = async () => pinnedFirst(inMyOrder(await db.notes.toArray(), "storyRank"));
  const names = async () => (await order()).map((n) => n.id).join("");

  it("stay above the rest, and go to the top of either half", async () => {
    await db.notes.bulkAdd([note("a", 1), note("b", 2), note("c", 3), note("d", 4)]);
    const flip = async (id: string) => pin(await order(), (await db.notes.get(id))!, "storyRank");
    await flip("c");
    expect(await names()).toBe("cabd");
    await flip("d");
    expect(await names()).toBe("dcab");
    await flip("c");
    expect(await names()).toBe("dcab");
    expect((await db.notes.get("c"))!.pinned).toBeUndefined();
    // The order in the book's own list of notes is a separate one.
    expect((await db.notes.toArray()).every((n) => n.rank === undefined)).toBe(true);
  });
});

describe("the library", () => {
  const books = [
    book("The Moonstone", { author: "Wilkie Collins", addedAt: 5 }),
    book("Emma", { author: "Jane Austen", lastReadAt: 9, marker: { chapter: 0, offset: 32 } }),
    book("Dracula", { author: "Bram Stoker", lastReadAt: 2, finished: true }),
  ];
  const names = (list: Book[]) => list.map(titleOf);

  it("sorts and finds books", () => {
    expect(names(sortBooks(books, "recent"))).toEqual(["Emma", "The Moonstone", "Dracula"]);
    expect(names(sortBooks(books, "title"))).toEqual(["Dracula", "Emma", "The Moonstone"]);
    expect(names(sortBooks(books, "author"))).toEqual(["Emma", "The Moonstone", "Dracula"]);
    expect(names(sortBooks([...books], "mine", ["Dracula", "Emma", "The Moonstone"]))[0]).toBe("Dracula");
    const ranked = [{ ...books[0]!, rank: 2 }, books[1]!, { ...books[2]!, rank: 1 }];
    expect(names(sortBooks(ranked, "mine"))).toEqual(["Dracula", "The Moonstone", "Emma"]);
    expect(names(findBooks(books, " aust EMM "))).toEqual(["Emma"]);
    expect(names(findBooks([book("Les Misérables")], "miserables"))).toHaveLength(1);
  });

  it("offers something to read next", () => {
    const more = [...books, book("Persuasion", { lastReadAt: 20 }), book("Elsewhere", { lastReadAt: 30 })];
    const here = new Set(more.map((b) => b.id).filter((id) => id !== "Elsewhere"));
    // Those begun come first. The one just finished, others finished, and those without a file here are left out.
    expect(names(readNext(more, "Persuasion", here))).toEqual(["Emma", "The Moonstone"]);
    expect(names(readNext(more, "Dracula", here))).toEqual(["Persuasion", "Emma", "The Moonstone"]);
    expect(readNext(books, "Emma", new Set())).toEqual([]);
  });

  it("says how far each has been read, and shows a reader's own title", () => {
    expect(books.map(stateOf)).toEqual(["next", "reading", "finished"]);
    expect(books.map(progressLabel)).toEqual(["Not started", "16% read", "Finished"]);
    expect(books.map(percentRead)).toEqual([0, 16, 100]);
    const dressed = book("x", { look: { title: "Mine", color: [1, 2, 3] } });
    expect([titleOf(dressed), authorOf(dressed), coverColor(dressed)]).toEqual(["Mine", "", [1, 2, 3]]);
    expect(findBooks([dressed], "mine")).toHaveLength(1);
  });

  it("puts only what's chosen on a public profile", () => {
    const secret = book("Secret", { lastReadAt: 1, favorite: true, place: { chapter: 1, offset: 42 } });
    const data = publicProfile("Ada", [...books, secret], ["reading", "next"]);
    expect(data.shelves.map((s) => [s.show, s.count])).toEqual([
      ["favorites", 1],
      ["finished", 1],
    ]);
    const text = JSON.stringify(publicProfile("Ada", [...books, secret], ["reading", "favorites"]));
    expect(text).not.toMatch(/Secret|Emma|chapter|place|marker/);
    expect(readPublic(JSON.parse(JSON.stringify(data)))).toEqual(data);
    expect(readPublic(null)).toBeNull();
    expect(readPublic({ name: "x", shelves: [{ show: "reading", books: [{ title: 5 }] }, { show: "bad" }] })).toEqual({
      name: "x",
      shelves: [{ show: "reading", count: 0, books: [{ title: "", author: "", color: [155, 33, 27] }] }],
    });
    expect(newHandle("Zoë O’Neil!")).toMatch(/^zo-e?-?o-neil-[0-9a-f]{10}$|^zoe-o-neil-[0-9a-f]{10}$/);
    expect(newHandle("読者")).toMatch(/^reader-[0-9a-f]{10}$/);
  });
});

describe("the story", async () => {
  const { chapters } = await parseEpub(new Blob([await readFile(`public${SAMPLE.file}`)]));
  const { guide: parts } = JSON.parse(await readFile(`public${SAMPLE.extras}`, "utf8")) as Extras;
  const marker = { chapter: 1, offset: chapterLength(chapters[1]!) };
  const guide = guideAt(parts, marker);
  const mortimer = guide.characters.find((c) => /Mortimer/.test(c.name))!;

  it("takes a reader's headline, and gives the guide's back", async () => {
    await saveHeadline("b", mortimer, "  Knows more   than he says ");
    const changed = withHeadlines(guide, await db.headlines.toArray());
    const mine = changed.characters.find((c) => c.id === mortimer.id)!;
    expect(mine.role).toBe("Knows more than he says");
    expect(mine.headline).toEqual({ guide: mortimer.role ?? "" });
    // Still theirs once the reader learns another name.
    const renamed = { ...mortimer, name: "Someone Else" };
    expect(withHeadlines({ ...guide, characters: [renamed] }, await db.headlines.toArray()).characters[0]!.role).toBe(
      mine.role,
    );
    await saveHeadline("b", mine, "");
    expect(await db.headlines.count()).toBe(0);
  });

  it("shows a reader's own name and leaf, and keeps everything saved about them when either is reset", async () => {
    const shown = async () =>
      withHeadlines(guide, await db.headlines.toArray()).characters.find((c) => c.id === mortimer.id)!;
    await saveName("b", mortimer, " The  Doctor ");
    await saveLeaf("b", await shown(), { shape: "oak", letters: "DOC" });
    await saveHeadline("b", await shown(), "Hm");
    const mine = await shown();
    expect(mine).toMatchObject({
      name: "The Doctor",
      renamed: true,
      role: "Hm",
      leaf: { shape: "oak", letters: "DO" },
    });
    expect(savedName(mine)).toBe(mortimer.name);
    const note = { about: { kind: "character", name: savedName(mine) }, text: "", quote: "" } as Note;
    expect(mentions(note, mine, "full") && mentions(note, mortimer, "full")).toBe(true);
    await saveName("b", mine, "");
    expect(await shown()).toMatchObject({ name: mortimer.name, role: "Hm", leaf: { shape: "oak" } });
    await saveLeaf("b", await shown(), {});
    await saveHeadline("b", await shown(), "");
    expect(await db.headlines.count()).toBe(0);
  });

  it("finds where everyone is first named, never past the marker", () => {
    for (const entry of [...guide.characters, ...guide.places]) {
      const { chapter, start, end } = firstMention(entry, chapters, marker);
      expect(end, entry.name).toBeGreaterThan(start);
      expect(chapter < marker.chapter || end <= marker.offset, entry.name).toBe(true);
    }
    const { chapter, start, end } = firstMention(mortimer, chapters, marker);
    // After the dedication.
    expect(chapter).toBe(1);
    expect(chapterText(chapters[1]!).slice(start, end)).toMatch(/Mortimer/);
  });

  it("files people by any of their names", () => {
    const told = tell(
      guide,
      chapters,
      marker,
      chapters.map((c) => c.title),
    );
    const folder = { id: "f", scope: "", name: "F", rank: 1, changedAt: 0 };
    const { filed, loose } = inFolders(told.people, [
      { ...folder, items: [mortimer.names[0]!.text, "Nobody", mortimer.name] },
    ]);
    expect(filed.get("f")!.map((e) => e.id)).toEqual([mortimer.id]);
    expect(loose).toHaveLength(told.people.length - 1);
  });

  it("says what happened last without going past the marker", () => {
    const event = lastEvent(parts, marker)!;
    expect(event.kind).toBe("story");
    expect(guide.story.at(-1)!.text).toContain(event.text.slice(0, 40));
    expect(lastEvent([], marker)).toBeNull();
    const words = lastWords(chapters, { chapter: 1, offset: 2000 })!;
    expect(chapterText(chapters[1]!).slice(0, 2000).replace(/\s+/g, " ")).toContain(words.text);
    expect(words.text.length).toBeGreaterThan(60);
    // At the start of a chapter it's the end of the one before.
    expect(lastWords(chapters, { chapter: 1, offset: 0 })!.chapter).toBe(0);
    expect(lastWords(chapters, { chapter: 0, offset: 0 })).toBeNull();
  });
});
