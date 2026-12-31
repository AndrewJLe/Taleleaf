import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { LONGEST, overBy } from "@/lib/limits";
import { highlightsOf } from "@/lib/text";
import type { Guide } from "@/lib/guide";
import {
  apply,
  keyOf,
  prepareTidy,
  related,
  remove,
  stillFits,
  toSuggestions,
  readNotes,
  combine as combineNotes,
  together,
} from "@/lib/tidy";
import type { Chapter, Note, Suggestion } from "@/lib/types";

const note = (id: string, text: string, over: Partial<Note> = {}): Note => ({
  id,
  bookId: "b",
  chapter: 1,
  start: Number(id.slice(1)) * 10,
  end: Number(id.slice(1)) * 10,
  quote: "",
  text,
  createdAt: Number(id.slice(1)),
  ...over,
});
const fact = (text: string, at: number) => ({ text, at, chapter: 1 });
const entry = (name: string, ...facts: ReturnType<typeof fact>[]) => ({
  id: name,
  kind: "character" as const,
  name,
  alsoKnownAs: [] as string[],
  deeds: new Map<number, string>(),
  seen: [],
  names: [{ text: name, at: 0, chapter: 1, real: true }],
  facts,
});
const guide: Guide = {
  characters: [entry("Mr. Barrymore", fact("He is the butler.", 50)), entry("Dr. Mortimer", fact("He has a dog.", 60))],
  places: [],
  reveals: [],
  ties: [],
  story: [],
};
const notes = [
  note("a1", "Barrymore crying at night?"),
  note("a2", "who was crying", { quote: "a sob" }),
  note("a3", "old boot stolen"),
];
const lines = (...text: string[]): Chapter => ({
  title: "",
  blocks: text.map((line) => ({ kind: "paragraph", text: line, marks: [] })),
});
const book = [lines("Before."), lines("Someone was crying at night.", "A boot was stolen.")];
const end = { chapter: 1, offset: 999 };
const prepared = prepareTidy(notes, guide, book, end, () => "I");
const yes = () => true;
const answer = { combine: [], link: [], fill: [] };

beforeEach(async () => {
  await db.notes.clear();
  await db.notes.bulkAdd(notes);
});
const texts = async () => Object.fromEntries((await db.notes.toArray()).map((n) => [n.id, n.text]));

it("sends notes and highlights from read pages, and facts only about who they mention", () => {
  expect(prepared.request.notes.map((n) => n.id)).toEqual(["n1", "n2", "n3"]);
  expect(prepared.request.facts).toEqual([{ id: "f1", about: "Mr. Barrymore", text: "He is the butler." }]);
  const some = readNotes([...notes, note("a4", "", { quote: "x" }), note("a9", "ahead")], (p) => p.offset < 90);
  expect(some.map((n) => n.id)).toEqual(["a1", "a2", "a3", "a4"]);
});

it("leaves out the oldest notes when there are too many", () => {
  const many = Array.from({ length: 100 }, (_, i) => note(`a${i}`, "x".repeat(1000)));
  const { request, left } = prepareTidy(many, guide, book, end, () => "");
  expect(request.notes.length + left).toBe(100);
  expect(left).toBeGreaterThan(50);
  expect([...prepareTidy(many, guide, book, end, () => "").notes.values()].some((n) => n.id === "a99")).toBe(true);
});

describe("long notes", () => {
  const suggest = (first: string) => {
    const long = [note("a1", first), note("a2", "more of the same")];
    const given = prepareTidy(long, guide, book, end, () => "I");
    const combine = [{ notes: ["n1", "n2"], text: "Both", why: "overlap" as const, quotes: [] }];
    return { sent: given.request.notes[0]!.text, found: toSuggestions({ ...answer, combine }, given, yes) };
  };

  it("are read to the end before they're combined", () => {
    const text = `${"x".repeat(9000)} the end`;
    const { sent, found } = suggest(text);
    expect(sent).toBe(text);
    expect(found).toHaveLength(1);
  });

  it("are never combined if only part of them was read, since the rest would be lost", () => {
    const { sent, found } = suggest(`${"x".repeat(12_000)} the end`);
    expect(sent).toHaveLength(10_000);
    expect(found).toEqual([]);
  });
});

describe("which suggestions are kept", () => {
  it("drops unknown notes, unknown facts, single notes and spoilers", () => {
    const found = toSuggestions(
      {
        combine: [
          { notes: ["n1", "n9"], text: "x", why: "overlap", quotes: [] },
          { notes: ["n1", "n1"], text: "x", why: "overlap", quotes: [] },
          { notes: ["n1", "n2"], text: "Selden cries", why: "overlap", quotes: [] },
        ],
        link: [{ notes: ["n1", "n2"], why: "Selden links them", quotes: [] }],
        fill: [
          { note: "n1", fact: "f9", text: "He is odd." },
          { note: "n1", fact: "f1", text: "His brother-in-law is Selden." },
        ],
      },
      prepared,
      (text) => !text.includes("Selden"),
    );
    expect(found).toEqual([]);
  });

  it("combines each note once, and doesn't also link the same two", () => {
    const found = toSuggestions(
      {
        ...answer,
        combine: [
          { notes: ["n1", "n2"], text: "ab", why: "overlap", quotes: [] },
          { notes: ["n2", "n3"], text: "bc", why: "overlap", quotes: [] },
        ],
        link: [
          { notes: ["n1", "n2"], why: "same", quotes: [] },
          { notes: ["n1", "n3"], why: "clues", quotes: [] },
          { notes: ["n3", "n1"], why: "again", quotes: [] },
        ],
      },
      prepared,
      yes,
    );
    expect(found.map((s) => s.kind)).toEqual(["combine", "link"]);
  });

  it("notices when notes have changed since", () => {
    const s: Suggestion = {
      kind: "combine",
      notes: [
        { id: "a1", text: notes[0]!.text },
        { id: "a3", text: "old" },
      ],
      text: "x",
    };
    expect(stillFits(s, notes, yes)).toBe(false);
    const fill: Suggestion = { kind: "fill", note: "a1", text: "x", source: { chapter: 1, offset: 50 } };
    expect(stillFits(fill, notes, yes)).toBe(true);
    expect(stillFits(fill, notes, () => false)).toBe(false);
    expect(stillFits(fill, notes.slice(1), yes)).toBe(false);
  });
});

describe("making a change", () => {
  const combine: Suggestion = {
    kind: "combine",
    notes: notes.slice(0, 2).map((n) => ({ id: n.id, text: n.text })),
    text: "Who was crying? Barrymore?",
  };

  /** Puts notes back the way the undo bar does. */
  const flip = async (from: Note[], to: Note[]) => {
    await db.notes.bulkDelete(from.map((n) => n.id));
    await db.notes.bulkPut(to);
  };

  it("leaves one note, undoes exactly, and redoes exactly", async () => {
    await db.notes.update("a3", { related: ["a1"] });
    const start = await db.notes.toArray();
    const { before, after, label } = await apply(combine);
    expect(label).toBe("Combined 2 notes into “Who was crying? Barrymore?”");
    expect(await texts()).toEqual({ a2: "Who was crying? Barrymore?", a3: "old boot stolen" });
    // The link to the note that went away now reaches the one that stayed.
    const done = await db.notes.toArray();
    expect(
      related(
        done.find((n) => n.id === "a2")!,
        done,
      ).map((n) => n.id),
    ).toEqual(["a3"]);
    await flip(after, before);
    expect(await db.notes.toArray()).toEqual(start);
    await flip(before, after);
    expect(await db.notes.toArray()).toEqual(done);
  });

  it("keeps both highlights, or only the chosen one", async () => {
    await db.notes.update("a1", { quote: "the night" });
    const marks = async () => (await db.notes.toArray()).flatMap(highlightsOf).map((h) => h.quote);
    const both = await apply(combine);
    expect(await texts()).toEqual({ a1: combine.text, a3: "old boot stolen" });
    expect(await marks()).toEqual(["the night", "a sob"]);
    await flip(both.after, both.before);
    expect((await db.notes.toArray()).map((n) => n.quote)).toEqual(["the night", "a sob", ""]);

    const one = await apply(combine, 1);
    expect(await marks()).toEqual(["a sob"]);
    expect(one.after[0]).toMatchObject({ start: 20, quote: "a sob" });
    expect(one.after[0]).not.toHaveProperty("more");
  });

  it("combines by hand without changing a word, even notes that already hold several highlights", async () => {
    await db.notes.update("a1", { quote: "one" });
    const first = await combineNotes([notes[1]!, notes[0]!], together([notes[1]!, notes[0]!]), "all");
    expect(first.after[0]!.text).toBe("Barrymore crying at night?\n\nwho was crying");
    const again = await combineNotes([first.after[0]!, notes[2]!], together([first.after[0]!, notes[2]!]), "all");
    expect(highlightsOf(again.after[0]!).map((h) => h.quote)).toEqual(["one", "a sob"]);
    expect(await db.notes.count()).toBe(1);
  });

  it("says what was deleted, and can put it back", async () => {
    const { before, after, label } = await remove([notes[0]!]);
    expect(label).toBe("Deleted the note “Barrymore crying at night?”");
    expect(await db.notes.count()).toBe(2);
    await flip(after, before);
    expect(await db.notes.get("a1")).toEqual(notes[0]);
  });

  it("changes nothing if a note was edited meanwhile", async () => {
    await db.notes.update("a2", { text: "new thought" });
    await expect(apply(combine)).rejects.toThrow();
    expect(await texts()).toMatchObject({ a1: notes[0]!.text, a2: "new thought" });
  });

  it("links from both sides, and adds a fact after the reader's words", async () => {
    await apply({ kind: "link", notes: ["a1", "a3"], why: "x" });
    await apply({ kind: "fill", note: "a1", text: "He is the butler.", source: { chapter: 1, offset: 49 } });
    const now = await db.notes.toArray();
    const get = (id: string) => now.find((n) => n.id === id)!;
    expect(related(get("a3"), now)).toEqual([get("a1")]);
    expect(get("a1").text).toBe("Barrymore crying at night?\nHe is the butler.");
  });
});

it("gives a suggestion the same key whichever way round it comes", () => {
  const link = (a: string, b: string) => keyOf({ kind: "link", notes: [a, b], why: "" });
  expect(link("a", "b")).toBe(link("b", "a"));
});

describe("who a note is about", () => {
  const filler = "The road ran on past fields and low stone walls towards the grey sea. ".repeat(12);
  const story = [
    lines(
      "“I seen you afore on the road,” the old woman said.",
      filler,
      "“Five candles to keep old Rigga company,” she said.",
      filler,
      "Rigga took the coin.",
      filler + filler + filler,
      "A strange man limped by the well.",
      "Later on, the old woman was a spy named Vex.",
    ),
  ];
  const text = story[0]!.blocks.map((b) => b.text).join("\n");
  const here = { chapter: 0, offset: text.indexOf("Later on") };
  const nobody: Guide = { characters: [], places: [], reveals: [], ties: [], story: [] };
  const mine = [
    note("a1", "The Old Woman has met the girl", { chapter: 0, start: 0 }),
    // Written several pages after the scene.
    note("a2", "Rigga took the coin", { chapter: 0, start: text.indexOf("A strange man") }),
  ];
  const ready = prepareTidy(mine, nobody, story, here, () => "One");
  const sent = ready.request.scenes.map((s) => s.text).join("\n");

  it("sends the scenes, even with no guide or a note readNotes later", () => {
    expect(sent).toContain("the old woman said");
    expect(sent).toContain("Rigga took the coin");
    expect(ready.request.notes.every((n) => n.scenes.length > 0)).toBe(true);
  });

  it("never sends past the marker", () => {
    expect(JSON.stringify(ready.request)).not.toContain("Vex");
  });

  it("keeps to a limit, however many notes there are", () => {
    const long = [lines(...Array.from({ length: 200 }, (_, i) => `Scene ${i} word${i}. ${filler}`))];
    const many = Array.from({ length: 150 }, (_, i) => note(`a${i}`, `word${i}`, { chapter: 0, start: i * 800 }));
    const { request } = prepareTidy(many, nobody, long, { chapter: 0, offset: 1e9 }, () => "");
    expect(request.scenes.reduce((sum, s) => sum + s.text.length, 0)).toBeLessThanOrEqual(24_000);
    expect(request.notes).toHaveLength(150);
  });

  it("shows the line that proves it, and refuses made-up proof", () => {
    const combine = (quotes: string[]) =>
      toSuggestions(
        { ...answer, combine: [{ notes: ["n1", "n2"], text: "Rigga", why: "overlap", quotes }] },
        ready,
        yes,
      );
    const [found] = combine(["Rigga took the coin"]);
    expect(found).toMatchObject({ kind: "combine", proof: [{ chapter: 0, quote: "Rigga took the coin" }] });
    expect(combine(["Rigga was the old woman"])).toEqual([]);
    expect(stillFits(found!, mine, () => true)).toBe(true);
    // Moving the marker back before the proof hides it.
    expect(stillFits(found!, mine, (p) => p.offset < 100)).toBe(false);
  });

  describe("highlights with no note", () => {
    const bare = [
      mine[0]!,
      note("a2", "", {
        chapter: 0,
        start: text.indexOf("Rigga took"),
        end: text.indexOf("Rigga took") + 19,
        quote: "Rigga took the coin",
      }),
    ];
    const given = prepareTidy(readNotes(bare, yes), nobody, story, here, () => "One");
    const suggest = (ids: string[], why: "overlap" | "same subject" = "same subject") =>
      toSuggestions({ ...answer, combine: [{ notes: ids, text: "Rewritten", why, quotes: [] }] }, given, yes);

    it("are sent, with their scene", () => {
      expect(given.request.notes.map((n) => [n.quote, n.text])).toEqual([
        ["", "The Old Woman has met the girl"],
        ["Rigga took the coin", ""],
      ]);
      expect(given.request.scenes.map((s) => s.text).join()).toContain("Rigga took the coin");
    });

    it("can be attached to a note, which keeps its words and the highlight", async () => {
      const [found] = suggest(["n1", "n2"]);
      expect(found).toMatchObject({ kind: "combine", text: "The Old Woman has met the girl" });
      await db.notes.clear();
      await db.notes.bulkAdd(bare);
      const { after } = await apply(found!);
      expect(after).toHaveLength(1);
      expect(highlightsOf(after[0]!).map((h) => h.quote)).toEqual(["Rigga took the coin"]);
    });

    it("are left alone when there's no note among them", () => {
      const only = prepareTidy([bare[1]!, { ...bare[1]!, id: "a5", start: 5 }], nobody, story, here, () => "");
      const found = toSuggestions(
        {
          combine: [{ notes: ["n1", "n2"], text: "x", why: "overlap", quotes: [] }],
          link: [{ notes: ["n1", "n2"], why: "x", quotes: [] }],
          fill: [],
        },
        only,
        yes,
      );
      expect(found).toEqual([]);
    });
  });

  it("only groups notes by subject within a chapter", () => {
    const apart = [note("a1", "one", { chapter: 0 }), note("a2", "two", { chapter: 1 })];
    const given = prepareTidy(apart, nobody, [...story, lines("Two.")], { chapter: 1, offset: 9 }, () => "");
    const kinds = (why: "overlap" | "same subject") =>
      toSuggestions({ ...answer, combine: [{ notes: ["n1", "n2"], text: "x", why, quotes: [] }] }, given, yes).length;
    expect([kinds("same subject"), kinds("overlap")]).toEqual([0, 1]);
  });

  it("gives every name the guide knows", () => {
    const known: Guide = {
      ...nobody,
      characters: [{ ...entry("Rigga", { text: "Is a seer.", at: 5, chapter: 0 }), alsoKnownAs: ["The old woman"] }],
    };
    expect(prepareTidy(mine, known, story, here, () => "").request.facts[0]!.about).toBe(
      "Rigga (also called The old woman)",
    );
  });
});

describe("the longest a note can be", () => {
  const full = "x".repeat(LONGEST.note);

  it("doesn't stop one that's longer already from being saved, unless it grows", () => {
    expect(overBy(full)).toBe(0);
    expect(overBy(`${full}yz`)).toBe(2);
    expect(overBy(`${full}yz`, `${full}yz`)).toBe(0);
    expect(overBy(`${full}yz!`, `${full}yz`)).toBe(1);
  });

  it("stops notes being combined into one that's too long, and leaves them as they were", async () => {
    const at = { bookId: "b", chapter: 0, start: 0, end: 0, quote: "", createdAt: 1 };
    const long = [
      { ...at, id: "l1", text: full },
      { ...at, id: "l2", text: "more" },
    ];
    await db.notes.bulkPut(long);
    await expect(combineNotes(long, together(long), "all")).rejects.toThrow("too long");
    expect(await db.notes.bulkGet(["l1", "l2"])).toEqual(long);
    const fill: Suggestion = { kind: "fill", note: "l1", text: "more", source: { chapter: 0, offset: 0 } };
    expect(stillFits(fill, long, () => true)).toBe(false);
    expect(stillFits({ ...fill, note: "l2" }, long, () => true)).toBe(true);
  });
});
