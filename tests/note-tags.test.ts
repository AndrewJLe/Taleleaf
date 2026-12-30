import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { db, removeBook } from "@/lib/db";
import { goingTo } from "@/lib/note-link";
import { deleteTag, pullTags, renameTag, tagNamed, tagNote, tagsOf, untagNote } from "@/lib/note-tags";
import { combine } from "@/lib/tidy";
import { makeUsual } from "@/lib/use-themes";
import { copyTheme, deleteTheme, restoreThemes, themesNow } from "@/lib/themes";
import { allThemes, themeStyles } from "@/lib/themes";
import { hueName, namedColors, namesToTags } from "@/lib/color-names";
import { finder, pieces, wordsOf } from "@/lib/find-notes";
import { tagging } from "@/lib/tag-color";
import type { Note, Shade } from "@/lib/types";

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
});

const note = (id: string, over: Partial<Note> = {}): Note => ({
  id,
  bookId: "b",
  chapter: 0,
  start: 0,
  end: 0,
  quote: "",
  text: id,
  createdAt: 1,
  ...over,
});
const tags = () => db.labels.where("bookId").equals("b").toArray();

describe("typing a tag", () => {
  it("takes it out once it's finished", () => {
    expect(pullTags("Why? #clue")).toEqual({ text: "Why? #clue", names: [] });
    expect(pullTags("Why? #clue ")).toEqual({ text: "Why? ", names: ["clue"] });
    expect(pullTags("#clue #book-club then more")).toEqual({ text: "then more", names: ["clue", "book-club"] });
    expect(pullTags("a #clue b")).toEqual({ text: "a b", names: ["clue"] });
  });
  it("leaves numbers, headings and web addresses alone", () => {
    for (const text of ["#1 suspect ", "# Heading ", "see page.html#part ", "C# is a note "])
      expect(pullTags(text)).toEqual({ text, names: [] });
  });
  it("keeps lines apart", () => expect(pullTags("one #clue\ntwo").text).toBe("one \ntwo"));
});

describe("tags", () => {
  it("belong to one book, and are found again by name", async () => {
    const id = await tagNamed("b", " #Clue ");
    expect(await tagNamed("b", "clue")).toBe(id);
    expect(await tagNamed("other", "clue")).not.toBe(id);
    expect(await tagNamed("b", " # ")).toBeNull();
    await tagNamed("b", "Suspect");
    const [one, two] = await tags();
    expect(one!.shade).not.toEqual(two!.shade);
  });

  it("can't end up with two the same", async () => {
    await tagNamed("b", "clue");
    await tagNamed("b", "suspect");
    const suspect = (await tags()).find((t) => t.name === "suspect")!;
    expect(await renameTag(suspect, "Clue")).toBe(false);
    expect(await renameTag(suspect, "Suspects")).toBe(true);
  });

  it("come off notes when deleted, and are back on them if that's undone", async () => {
    const id = (await tagNamed("b", "clue"))!;
    await db.notes.add(note("n"));
    await tagNote(note("n"), id);
    await tagNote(note("n"), id);
    const now = (await db.notes.get("n"))!;
    expect(now.tags).toEqual([id]);
    const [tag] = await tags();
    await deleteTag(tag!);
    expect(tagsOf(now.tags, await tags())).toEqual([]);
    await db.labels.put(tag!);
    expect(tagsOf(now.tags, await tags())).toHaveLength(1);
    await untagNote(now, id);
    expect((await db.notes.get("n"))!.tags).toBeUndefined();
  });

  it("are kept when notes are combined, and go with their book", async () => {
    await db.notes.bulkAdd([note("x", { tags: ["1", "2"] }), note("y", { tags: ["2", "3"] })]);
    const { after } = await combine([note("x"), note("y")], "both", "all");
    expect(after[0]!.tags).toEqual(["1", "2", "3"]);
    await tagNamed("b", "clue");
    await removeBook("b");
    expect(await tags()).toEqual([]);
  });
});

it("says where a note goes", () => {
  const label = () => "Chapter I";
  expect(goingTo({ quote: "words", chapter: 0 }, label)).toBe("Go to passage");
  expect(goingTo({ quote: "", chapter: 0 }, label)).toBe("Go to Chapter I");
});

it("puts highlight colours back when changing them is cancelled", async () => {
  const own = await copyTheme(allThemes([])[0]!, "Mine");
  const before = await themesNow(null);
  await makeUsual(own);
  await deleteTheme((await db.themes.toArray())[0]!);
  await restoreThemes(null, before);
  const now = await themesNow(null);
  expect(now.usual).toBeUndefined();
  expect(now.themes[0]!.gone).toBeUndefined();
});

describe("tags and highlight colours", () => {
  const quoted = (id: string, more: Partial<Note> = {}) => note(id, { quote: "words", end: 5, ...more });

  it("give a passage without a colour the tag's, and leave a chosen colour alone", () => {
    expect(tagging(quoted("a"), ["t"])).toEqual({ tags: ["t"], color: "tag.t" });
    expect(tagging(quoted("a", { color: "blue" }), ["t"])).toEqual({ tags: ["t"], color: "blue" });
    // Taking that tag off moves on to the next, or back to plain.
    expect(tagging(quoted("a", { color: "tag.t" }), ["u"])).toEqual({ tags: ["u"], color: "tag.u" });
    expect(tagging(quoted("a", { color: "tag.t" }), [])).toEqual({ tags: undefined, color: undefined });
    expect(tagging(note("a"), ["t"])).toEqual({ tags: ["t"] });
    expect(themeStyles([], [{ id: "t", bookId: "b", name: "x", shade: [200, 60, 80], changedAt: 0 }])).toContain(
      '[data-color="tag.t"]',
    );
  });

  it("turns names that colours had into tags, the same on every device", () => {
    const themes = [
      { id: "x", name: "Mine", changedAt: 0, inks: [{ id: "x.1", name: "Alibis", shade: [200, 60, 80] as Shade }] },
    ];
    const named = namedColors(themes, [
      { id: "yellow", name: "Clues", on: true, changedAt: 0 },
      { id: "green", name: "", on: true, changedAt: 0 },
      { id: "blue", name: "Blue", on: true, changedAt: 0 },
    ]);
    expect(named.map((n) => n.name)).toEqual(["Alibis", "Clues"]);
    const notes = [
      quoted("a", { color: "yellow", tags: ["mine"] }),
      quoted("b", { color: "blue" }),
      quoted("c", { color: "x.1", more: [{ chapter: 0, start: 9, end: 12, quote: "too", color: "yellow" }] }),
    ];
    const known = [{ id: "old", bookId: "b", name: "alibis", shade: [1, 1, 1] as Shade, changedAt: 0 }];
    const made = namesToTags(named, notes, known, 7);
    expect(made.tags.map((t) => [t.id, t.name])).toEqual([["b.yellow", "Clues"]]);
    expect(made.notes.map((n) => [n.id, n.tags])).toEqual([
      ["a", ["mine", "b.yellow"]],
      ["c", ["old", "b.yellow"]],
    ]);
    expect(made.notes[0]!.color).toBe("yellow");
  });

  it("says what a colour is", () => {
    const shades: Shade[] = [
      [48, 93, 79],
      [152, 39, 82],
      [209, 76, 87],
      [328, 75, 89],
      [10, 89, 85],
      [32, 45, 60],
      [0, 0, 100],
    ];
    expect(shades.map(hueName)).toEqual(["Yellow", "Green", "Blue", "Pink", "Red", "Brown", "White"]);
  });
});

it("finds notes by their words, passages and tags", () => {
  const tags = [{ id: "t", bookId: "b", name: "Clue", shade: [1, 1, 1] as Shade, changedAt: 0 }];
  const one = note("a", { text: "Café talk", quote: "the “Moor” itself", tags: ["t"] });
  const found = (query: string) => finder(query)(...wordsOf(one, tags));
  expect([found("cafe"), found('"moor"'), found("#clue"), found("boots"), found(" ")]).toEqual([
    true,
    true,
    true,
    false,
    true,
  ]);
  expect(pieces("The moor, a Moor.", "moor")).toEqual(["The ", "moor", ", a ", "Moor", "."]);
});
