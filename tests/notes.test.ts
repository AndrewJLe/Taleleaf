import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { addBook, addNote, db, removeBook } from "@/lib/db";
import { selectedPassage } from "@/lib/selection";
import { blockStarts, highlightsOf, inBookOrder, noteAt, trimSpan, wholeWords } from "@/lib/text";
import { assign, combine, recolor, removeHighlight } from "@/lib/tidy";
import type { Chapter, Note } from "@/lib/types";

const chapter: Chapter = {
  title: "1",
  blocks: [
    { kind: "heading", text: "One", marks: [] },
    { kind: "paragraph", text: "The quick brown fox.", marks: [] },
    { kind: "paragraph", text: "Jumps over.", marks: [] },
  ],
};

const note = (over: Partial<Note>): Note => ({
  id: "n",
  bookId: "b",
  chapter: 0,
  start: 0,
  end: 5,
  quote: "x",
  text: "",
  createdAt: 0,
  ...over,
});

it("trims white space from both ends", () => {
  expect(trimSpan("  hi there ", 0, 11)).toEqual({ start: 2, end: 10 });
  expect(trimSpan("a   b", 1, 4)).toBeNull();
  expect(trimSpan("abc", -5, Infinity)).toEqual({ start: 0, end: 3 });
});

it("never cuts a word in half", () => {
  const text = "Mr. Holmes, who’d usually";
  const whole = (a: number, b: number) => {
    const s = wholeWords(text, a, b);
    return text.slice(s.start, s.end);
  };
  expect(whole(6, 13)).toBe("Holmes, who");
  expect(whole(4, 10)).toBe("Holmes");
  expect(whole(0, text.length)).toBe(text);
});

it("orders notes by place, and picks the closest highlight under a click", () => {
  const notes = [
    note({ id: "late", chapter: 1 }),
    note({ id: "wide", start: 2, end: 50 }),
    note({ id: "tight", start: 10, end: 20 }),
  ];
  expect(inBookOrder(notes).map((n) => n.id)).toEqual(["wide", "tight", "late"]);
  expect(noteAt(notes, 12)?.id).toBe("tight");
  expect(noteAt(notes, 20)?.id).toBe("wide");
  expect(noteAt(notes, 60)).toBeUndefined();
});

describe("selectedPassage", () => {
  const render = () => {
    document.body.innerHTML = `<header>x</header><div id="flow"></div><footer>after</footer>`;
    const flow = document.getElementById("flow")!;
    const starts = blockStarts(chapter.blocks);
    chapter.blocks.forEach((b, i) => {
      const el = document.createElement("p");
      el.dataset.start = String(starts[i]);
      // Text in pieces, as it is when part of it is italic or highlighted.
      el.innerHTML = `<span>${b.text.slice(0, 4)}</span><mark>${b.text.slice(4)}</mark>`;
      flow.append(el);
    });
    return flow;
  };
  const select = (a: Node, i: number, b: Node, j: number) => {
    const s = window.getSelection()!;
    s.removeAllRanges();
    s.setBaseAndExtent(a, i, b, j);
    return s;
  };
  const text = (flow: HTMLElement, block: number, piece: number) => flow.children[block]!.children[piece]!.firstChild!;

  it("finds text across pieces and paragraphs", () => {
    const flow = render();
    const s = select(text(flow, 1, 0), 0, text(flow, 1, 1), 5);
    expect(selectedPassage(s, flow, chapter, 0, 999)).toEqual({ start: 4, end: 13, quote: "The quick" });
    const across = select(text(flow, 1, 1), 12, text(flow, 2, 1), 1);
    expect(selectedPassage(across, flow, chapter, 0, 999)?.quote).toBe("fox.\nJumps");
  });

  it("handles a triple click, which ends at the next paragraph", () => {
    const flow = render();
    const s = select(text(flow, 1, 0), 0, flow.children[2]!, 0);
    expect(selectedPassage(s, flow, chapter, 0, 999)?.quote).toBe("The quick brown fox.");
  });

  it("stays within the page and ignores text outside the book", () => {
    const flow = render();
    const past = select(text(flow, 1, 0), 0, document.querySelector("footer")!.firstChild!, 2);
    expect(selectedPassage(past, flow, chapter, 0, 13)?.quote).toBe("The quick");
    const outside = select(document.querySelector("header")!.firstChild!, 0, text(flow, 1, 0), 3);
    expect(selectedPassage(outside, flow, chapter, 0, 999)).toBeNull();
  });
});

describe("storage", () => {
  beforeEach(async () => {
    await Promise.all([db.books.clear(), db.texts.clear(), db.notes.clear()]);
  });

  it("removes a book's notes with it, and no others", async () => {
    const id = await addBook({ title: "T", author: "A", cover: null, chapters: [chapter] });
    const base = { chapter: 0, start: 4, end: 7, quote: "The", text: "hi" };
    await addNote({ ...base, bookId: id });
    await addNote({ ...base, bookId: "other" });
    await removeBook(id);
    expect((await db.notes.toArray()).map((n) => n.bookId)).toEqual(["other"]);
  });
});

describe("highlight colours", () => {
  beforeEach(() => db.notes.clear());
  const spot = { bookId: "b", chapter: 0, start: 4, end: 9, quote: "quick" };
  const other = { chapter: 1, start: 2, end: 6, quote: "over" };

  it("changes one highlight's colour and leaves the rest of the note alone", async () => {
    const saved = await addNote({ ...spot, text: "fast", more: [{ ...other, color: "red" }] });
    await recolor(saved, spot, "blue");
    expect(await db.notes.get(saved.id)).toEqual({ ...saved, color: "blue" });
    await recolor((await db.notes.get(saved.id))!, other, "pink");
    expect(await db.notes.get(saved.id)).toEqual({ ...saved, color: "blue", more: [{ ...other, color: "pink" }] });
  });

  it("deletes a highlight with its note, unless the note has other highlights", async () => {
    const alone = await addNote({ ...spot, color: "blue", text: "fast" });
    const change = await removeHighlight(alone, spot);
    expect(await db.notes.count()).toBe(0);
    expect(change).toEqual({ label: "Deleted the highlight and its note “fast”", before: [alone], after: [] });

    const both = await addNote({ ...spot, color: "blue", text: "fast", more: [other] });
    await removeHighlight(both, spot);
    const left = await db.notes.get(both.id);
    // The colour went with the highlight it belonged to.
    expect(left).toEqual({ id: both.id, bookId: "b", createdAt: both.createdAt, text: "fast", ...other });
  });

  it("keeps each highlight's colour when notes are combined", async () => {
    const plain = await addNote({ ...spot, text: "one" });
    const red = await addNote({ bookId: "b", ...other, color: "red", text: "two" });
    const kept = await combine([plain, red], "both", "all");
    expect(highlightsOf(kept.after[0]!).map((h) => h.color)).toEqual([undefined, "red"]);
    await db.notes.clear();
    await db.notes.bulkAdd([
      { ...plain, color: "blue" },
      { ...red, color: undefined },
    ]);
    const second = await combine([plain, red], "both", 1);
    expect(second.after[0]).not.toHaveProperty("color", "blue");
  });

  it("puts a passage with someone's notes, using the highlight that's there", async () => {
    const about = { kind: "character", name: "The fox" } as const;
    const made = await assign("b", spot, about);
    expect(made.label).toBe("Added to the fox");
    expect(await db.notes.toArray()).toMatchObject([{ quote: "quick", text: "", about }]);

    await db.notes.clear();
    const saved = await addNote({ ...spot, color: "red", text: "fast" });
    const change = await assign("b", spot, about, saved);
    expect(await db.notes.toArray()).toEqual([{ ...saved, about }]);
    expect(change.before).toEqual([saved]);
  });
});
