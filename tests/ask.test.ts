import { readFile } from "node:fs/promises";
import { beforeAll, describe, expect, it } from "vitest";
import { check, endingOf, pickPassages, prepare, readSoFar } from "@/lib/ask";
import { parseEpub } from "@/lib/epub";
import { guideAt } from "@/lib/guide";
import { chapterText } from "@/lib/text";
import type { Asked, Chapter } from "@/lib/types";

let chapters: Chapter[];
beforeAll(async () => {
  const file = await readFile("public/samples/hound-of-the-baskervilles.epub");
  chapters = (await parseEpub(new Blob([new Uint8Array(file)]))).chapters;
});
const none = guideAt([], { chapter: 0, offset: 0 });
const marker = { chapter: 4, offset: 5000 };
const asking = (question: string) => ({ question, about: "" });
const ready = (question: string, earlier: Asked[] = []) =>
  prepare(asking(question), chapters, marker, none, earlier, (i) => chapters[i]!.title);

describe("what is sent", () => {
  it("never goes past the marker, down to the letter", () => {
    const pieces = readSoFar(chapters, marker);
    expect(pieces.at(-1)).toMatchObject({ chapter: 4, end: 5000 });
    expect(pieces.every((p) => p.chapter < 4 || (p.chapter === 4 && p.end <= 5000))).toBe(true);
    for (const p of pieces) expect(chapterText(chapters[p.chapter]!).slice(p.start, p.end)).toBe(p.text);
    // Selden first appears later on.
    expect(JSON.stringify(ready("Who is Selden?").request.passages)).not.toContain("Selden");
  });

  it("stays small even with the whole book read", () => {
    const end = { chapter: chapters.length - 1, offset: 1e9 };
    for (const q of ["Who is Barrymore?", "Remind me of the story so far", "Holmes Watson moor hound Henry"]) {
      const passages = pickPassages(readSoFar(chapters, end), q);
      expect(passages.reduce((sum, p) => sum + p.text.length, 0)).toBeLessThan(11_000);
    }
  });

  it("finds the passage that answers the question", () => {
    const { passages } = prepare(
      asking("What was written on the walking stick?"),
      chapters,
      marker,
      none,
      [],
      () => "",
    );
    expect(passages.map((p) => p.text).join()).toContain("C.C.H.");
    expect(ready("What happened to Sir Charles?").request.passages).toMatch(/Sir Charles/);
  });

  it("uses the question before for a follow-up", () => {
    const earlier = [{ question: "Who stole the boot?", answer: "A boot went missing at the hotel." } as Asked];
    const { request } = ready("Why did he do that?", earlier);
    expect(request.earlier).toHaveLength(1);
    expect(request.passages).toMatch(/boot/);
  });

  it("draws a recap from all through what's been read", () => {
    const { passages } = ready("Remind me of the story so far");
    expect(new Set(passages.map((p) => p.chapter)).size).toBeGreaterThanOrEqual(4);
  });

  it("copes with no pages read", () => {
    expect(readSoFar(chapters, { chapter: 0, offset: 0 })).toEqual([]);
    expect(pickPassages([], "Who?", true)).toEqual([]);
  });
});

describe("what is shown", () => {
  const run = (answer: string, quotes: string[] = [], question = "Who is it?") => {
    const { passages } = ready("Tell me about Dr. Mortimer");
    return check({ answer, quotes }, asking(question), chapters, marker, passages);
  };

  it("leaves out sentences that name someone from later on", () => {
    const result = run("Dr. Mortimer is a country doctor. The man on the moor is Selden. He has a dog.");
    expect(result).toMatchObject({ answer: "Dr. Mortimer is a country doctor. He has a dog.", trimmed: true });
    expect(run("Selden did it.")).toMatchObject({ answer: "", trimmed: true });
  });

  it("allows a name the reader used themselves", () => {
    expect(run("Selden hasn’t come up yet.", [], "Who is Selden?").trimmed).toBe(false);
  });

  it("keeps ordinary answers whole", () => {
    const answer = "You can’t tell yet from what you’ve read. Perhaps Sir Henry knows!\n\nHolmes suspects someone.";
    expect(run(answer)).toMatchObject({ answer, trimmed: false });
  });

  it("links real quotes and drops invented ones", () => {
    const { passages } = ready("Tell me about Dr. Mortimer");
    const words = passages[0]!.text.trim().slice(10, 60);
    const { sources } = run("Yes.", [words.toUpperCase(), "these words are not in the book"]);
    expect(sources).toHaveLength(1);
    const source = sources[0]!;
    expect(chapterText(chapters[source.chapter]!).slice(source.start, source.end)).toBe(source.quote);
  });
});

describe("how a question turned out", () => {
  it("is told from what's left of the answer", () => {
    expect(endingOf({ answer: "He’s a doctor.", trimmed: false }, true)).toBe("found");
    // Something was still said, so it's an answer even without the sentence that was left out.
    expect(endingOf({ answer: "He’s a doctor.", trimmed: true }, true)).toBe("found");
    expect(endingOf({ answer: "", trimmed: true }, true)).toBe("secret");
    expect(endingOf({ answer: "You can’t tell from what you’ve read so far.", trimmed: false }, false)).toBe("sorry");
    expect(endingOf({ answer: "", trimmed: false }, false)).toBe("sorry");
  });
});
