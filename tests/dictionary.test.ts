import { afterEach, expect, it, vi } from "vitest";
import { define, lookupFor } from "@/lib/dictionary";

/** What Wiktionary really answers, cut down. */
const form = (how: string, of: string) =>
  `<span class="form-of-definition use-with-mention">${how} of <span class="form-of-definition-link"><i lang="en"><a href="/wiki/${of}#English">${of}</a></i></span></span>`;
const PAGES: Record<string, unknown> = {
  pugnacious: {
    en: [
      {
        partOfSpeech: "Adjective",
        language: "English",
        definitions: [{ definition: 'Having a <a href="/wiki/tendency">tendency</a> to argue.' }],
      },
    ],
  },
  stood: {
    en: [{ partOfSpeech: "Verb", language: "English", definitions: [{ definition: form("simple past", "stand") }] }],
  },
  stand: {
    en: [
      {
        partOfSpeech: "Verb",
        language: "English",
        definitions: [
          { definition: "" },
          { definition: "To be upright.<style>.x{color:red}</style>" },
          { definition: "To rise." },
          { definition: "A third meaning." },
        ],
      },
      { partOfSpeech: "Noun", language: "English", definitions: [{ definition: "A device to hold something." }] },
    ],
  },
  Strand: { en: [{ partOfSpeech: "Proper noun", language: "English", definitions: [{ definition: "A street." }] }] },
  chat: { fr: [{ partOfSpeech: "Noun", language: "French", definitions: [{ definition: "cat" }] }] },
};

function answer() {
  const asked: string[] = [];
  vi.stubGlobal("fetch", async (url: string) => {
    const word = decodeURIComponent(url.split("/").at(-1)!);
    asked.push(word);
    const page = PAGES[word];
    return page ? Response.json(page) : Response.json({ status: 404 }, { status: 404 });
  });
  return asked;
}
afterEach(() => vi.unstubAllGlobals());

it("only looks up a word or two", () => {
  expect(lookupFor("“pugnacious,")).toBe("pugnacious");
  expect(lookupFor("Holmes’s")).toBe("Holmes");
  expect(lookupFor("dressing-gown")).toBe("dressing-gown");
  expect(lookupFor("hansom cab")).toBe("hansom cab");
  expect(lookupFor("a strong, pugnacious face")).toBeNull();
  expect(lookupFor("ten. When")).toBeNull();
  expect(lookupFor("1742")).toBeNull();
});

it("gives plain words, and asks only once", async () => {
  const asked = answer();
  const found = await define("Pugnacious");
  expect(found?.word).toBe("pugnacious");
  expect(found?.senses).toEqual([{ part: "adjective", meanings: ["Having a tendency to argue."] }]);
  await define("Pugnacious");
  expect(asked).toEqual(["pugnacious"]);
});

it("explains a form of a word by the word itself", async () => {
  answer();
  const found = await define("stood");
  expect(found?.form).toEqual({ how: "simple past of", of: "stand" });
  expect(found?.senses).toEqual([{ part: "verb", meanings: ["To be upright.", "To rise."] }]);
});

it("keeps the capital when only that's in the dictionary, and leaves out other languages", async () => {
  answer();
  expect((await define("Strand"))?.word).toBe("Strand");
  expect(await define("chat")).toBeNull();
  expect(await define("zzqqxx")).toBeNull();
});

it("can try again after a failure", async () => {
  vi.stubGlobal("fetch", async () => Response.json({}, { status: 429 }));
  await expect(define("moor")).rejects.toThrow();
  PAGES.moor = PAGES.pugnacious;
  answer();
  expect(await define("moor")).not.toBeNull();
});
