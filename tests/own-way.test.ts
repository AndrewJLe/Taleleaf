import { beforeEach, describe, expect, it } from "vitest";
import { storyChapters } from "@/lib/chapter-names";
import { draftOf, dropDraftsOf, parseDrafts } from "@/lib/drafts";
import { isPiece } from "@/lib/words";
import { firstLetters, wholeName } from "@/lib/headlines";
import { aboutDeleting } from "@/lib/ask-first";
import { linkChange, linkOf, linksOf, unlinked, withChapter } from "@/lib/note-link";
import type { Chapter, Note } from "@/lib/types";

const chapter = (text: string): Chapter =>
  ({ title: "Chapter 1", blocks: [{ kind: "paragraph", text, marks: [] }] }) as unknown as Chapter;

describe("names", () => {
  it("know when one is only part of another", () => {
    expect(isPiece("Moon's", "Moon’s Spawn")).toBe(true);
    expect(isPiece("Mortimer", "Dr. James Mortimer")).toBe(true);
    expect(isPiece("Dr. James Mortimer", "Mortimer")).toBe(false);
    expect(isPiece("Mrs. Stapleton", "Beryl Stapleton")).toBe(false);
    expect(isPiece("Rake", "Rake")).toBe(false);
  });

  const read =
    (text: string, offset = 10_000) =>
    (name: string) =>
      wholeName(name, [chapter(text)], { chapter: 0, offset });

  it("are finished the way the book always says them", () => {
    const text = "Above the city hung Moon’s Spawn. She stared at Moon’s Spawn, then at Paran. Captain Paran sighed.";
    expect(read(text)("Moon's")).toBe("Moon's Spawn");
    expect(read(text)("Paran")).toBeNull();
  });

  it("aren't finished on a guess, or from pages further on", () => {
    expect(read("The Moon’s Spawn rose.")("Moon's")).toBeNull();
    expect(read("Baker Street. Then Baker Said. Baker went on.")("Baker")).toBeNull();
    const text = "Moon’s Spawn hung there. Later, Moon’s Spawn fell.";
    expect(read(text, 30)("Moon's")).toBeNull();
  });

  it("have at most two letters on a leaf, however they're typed", () => {
    expect(firstLetters(" MSX")).toBe("MS");
    expect(firstLetters("👩‍🚀🌙✨")).toBe("👩‍🚀🌙");
  });
});

describe("the chapters of a story", () => {
  const only = (titles: string[], lengths = titles.map(() => 10_000)) =>
    titles.filter((_, i) => storyChapters(titles, lengths)[i]);

  it("go from the prologue to the epilogue", () => {
    const titles =
      "Cover,Dedication,Acknowledgements,Dramatis Personae,Prologue,Book One: Pale,Chapter One,Chapter Two,Epilogue,Glossary,Acknowledgements,Preview of the next book".split(
        ",",
      );
    const lengths = titles.map((t) => (t === "Book One: Pale" ? 200 : 10_000));
    expect(only(titles, lengths)).toEqual(["Prologue", "Chapter One", "Chapter Two", "Epilogue"]);
  });

  it("leave out what's around it when nothing is numbered", () => {
    expect(only(["Acknowledgements", "The Boy", "The Road", "About the Author"])).toEqual(["The Boy", "The Road"]);
  });

  it("keep parts that hold the story themselves, and what comes between chapters", () => {
    expect(only(["Part One", "Part Two"])).toEqual(["Part One", "Part Two"]);
    expect(only(["Chapter 1", "Interlude", "Chapter 2"])).toEqual(["Chapter 1", "Interlude", "Chapter 2"]);
  });
});

describe("drafts", () => {
  beforeEach(() => localStorage.clear());

  it("survive damage, and don't last forever", () => {
    expect(parseDrafts("nonsense")).toEqual({});
    expect(parseDrafts("null")).toEqual({});
    const day = 86_400_000;
    const kept = parseDrafts(
      JSON.stringify({ a: { text: "x", at: 95 * day }, b: { text: "y", at: day }, c: 3 }),
      100 * day,
    );
    expect(Object.keys(kept)).toEqual(["a"]);
  });

  it("go when their book does", () => {
    const [mine, other] = [draftOf.newNote("b1"), draftOf.newNote("b2")];
    localStorage.setItem(
      "taleleaf:drafts",
      JSON.stringify({ [mine]: { text: "x", at: Date.now() }, [other]: { text: "y", at: Date.now() } }),
    );
    dropDraftsOf("b1");
    expect(Object.keys(JSON.parse(localStorage.getItem("taleleaf:drafts")!) as object)).toEqual([other]);
  });
});

describe("a note without a passage", () => {
  const note: Note = { id: "n", bookId: "b", chapter: 2, start: 5, end: 5, quote: "", text: "Hm", createdAt: 1 };
  const page = { chapter: 4, offset: 90 };

  const none = { page: false, chapter: false };
  const loose: Note = { ...note, loose: true };
  const moved = { chapter: 4, start: 90, end: 90 };

  it("goes with its page, its chapter, both or neither", () => {
    expect(linkChange(note, { page: true, chapter: false }, page)).toEqual({});
    expect(linkChange(note, { page: true, chapter: true }, page)).toEqual({ inChapter: true });
    expect(linkChange(note, { page: false, chapter: true }, page)).toEqual({ loose: true, inChapter: true });
    expect(linkChange(note, none, page)).toEqual({ loose: true });
    // One that went with neither goes where the reader is now.
    expect(linkChange(loose, { page: true, chapter: false }, page)).toEqual({ ...moved });
    expect(linkChange(loose, { page: false, chapter: true }, page)).toEqual({ loose: true, inChapter: true, ...moved });
    // One in a chapter already stays there, unless it's put on this page.
    const there: Note = { ...loose, inChapter: true };
    expect(linkChange(there, { page: false, chapter: true }, page)).toEqual({ loose: true, inChapter: true });
    expect(linkChange(there, { page: true, chapter: true }, page)).toEqual({ inChapter: true, ...moved });
    expect([note, loose, there].map(unlinked)).toEqual([false, true, false]);
    expect([withChapter(there, 2), withChapter(there, 4), withChapter(note, 2)]).toEqual([true, false, false]);
    expect(linksOf(none)).toEqual({ loose: true });
  });

  it("names the chapter it would go with", () => {
    const name = (n: Note, on: boolean) => linkOf(n, 4, String)!.chapterName!(on);
    expect([name(note, true), name(note, false)]).toEqual(["2", "2"]);
    expect([name(loose, false), name({ ...loose, inChapter: true }, false)]).toEqual(["4", "2"]);
    expect(name({ ...loose, inChapter: true }, true)).toBe("4");
  });

  it("is the only kind that's asked about", () => {
    expect(linkOf({ ...note, quote: "words" }, 4, String)).toBeUndefined();
    expect(linkOf(loose, 4, String)).toMatchObject({ page: false, chapter: false, where: "current page" });
    // On a chapter's own page there's no choice about the chapter.
    expect(linkOf({ ...note, about: { kind: "chapter", chapter: 2 } }, 4, String)!.chapterName).toBeUndefined();
  });
});

it("asks before deleting what someone wrote, and not about a bare highlight", () => {
  const bare = { text: "", quote: "words" };
  const mine = { text: "Why?", quote: "words" };
  expect(aboutDeleting([bare])).toBeNull();
  expect(aboutDeleting([])).toBeNull();
  expect(aboutDeleting([mine])!.body).toContain("“Why?” Its highlight goes too.");
  expect(aboutDeleting([{ text: "Why?", quote: "" }])!.body).toBe("“Why?”");
  expect(aboutDeleting([bare, bare])!.title).toBe("Delete 2 notes?");
  expect(aboutDeleting([bare, mine])!.body).toContain("1 of them");
});
