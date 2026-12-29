import { z } from "zod";

/**
 * Looks words up in Wiktionary, straight from the reader's browser. Only the word itself is sent.
 */

const SOURCE = "https://en.wiktionary.org";
/** Long enough for a slow connection. */
const PATIENCE = 12_000;
/** The most parts of speech, and meanings for each, that fit in a small box. */
const PARTS = 3;
const MEANINGS = 2;

export interface Sense {
  /** Such as "noun". */
  part: string;
  meanings: string[];
}

export interface Definition {
  /** The word as the dictionary has it. */
  word: string;
  /** What kind of form it is, such as "past participle of", and of which word, whose meanings are given. */
  form: { how: string; of: string } | null;
  senses: Sense[];
  /** Its page, for reading more. */
  page: string;
}

const Answer = z.object({
  en: z
    .array(z.object({ partOfSpeech: z.string(), definitions: z.array(z.object({ definition: z.string() })) }))
    .optional(),
});

/** What was selected as something to look up, or null if it's more than a word or two. */
export function lookupFor(quote: string): string | null {
  const text = quote
    .replace(/[\u2060\u00ad\u200b]/g, "")
    .replace(/’/g, "'")
    .replace(/\s+/g, " ")
    .replace(/^[^\p{L}]+|[^\p{L}]+$/gu, "")
    .replace(/'s$/, "");
  return /^\p{L}[\p{L}'-]*( \p{L}[\p{L}'-]*){0,2}$/u.test(text) && text.length <= 40 ? text : null;
}

const found = new Map<string, Definition | null>();

/** Finds what a word means. Null if the dictionary doesn't have it. */
export async function define(word: string): Promise<Definition | null> {
  const known = found.get(word);
  if (known !== undefined) return known;
  const small = word.toLowerCase();
  let definition: Definition | null = null;
  // A capital is mostly there because a sentence starts with it. Failing that, it's part of the word.
  for (const spelling of new Set([small, word])) {
    definition = await read(spelling);
    if (definition) break;
  }
  found.set(word, definition);
  return definition;
}

async function read(word: string): Promise<Definition | null> {
  const entries = await fetchEntries(word);
  const senses: Sense[] = [];
  let form: Definition["form"] = null;
  for (const { part, meanings } of entries) {
    const [first] = meanings;
    if (!first?.of) {
      senses.push({ part, meanings: meanings.filter((m) => !m.of).map((m) => m.text) });
    } else if (!form && first.of !== word) {
      // "Stood" only says that it's the past of "stand", so give what that means.
      const base = (await fetchEntries(first.of)).filter((e) => e.part === part);
      const told = base.flatMap((e) => e.meanings.filter((m) => !m.of).map((m) => m.text));
      if (told.length === 0) continue;
      form = { how: first.how, of: first.of };
      senses.push({ part, meanings: told });
    }
  }
  if (senses.length === 0) return null;
  return {
    word,
    form,
    senses: senses.slice(0, PARTS).map((s) => ({ ...s, meanings: s.meanings.slice(0, MEANINGS) })),
    page: `${SOURCE}/wiki/${encodeURIComponent(word)}#English`,
  };
}

interface Meaning {
  text: string;
  /** What it says before the word it's a form of. */
  how: string;
  /** The word it's a form of, if that's all it says. */
  of: string | null;
}

async function fetchEntries(word: string): Promise<{ part: string; meanings: Meaning[] }[]> {
  const response = await fetch(`${SOURCE}/api/rest_v1/page/definition/${encodeURIComponent(word)}`, {
    // Wikimedia asks apps to say who they are.
    headers: { "Api-User-Agent": "TaleLeaf (https://github.com/AndrewJLe/taleleaf)" },
    referrerPolicy: "no-referrer",
    signal: AbortSignal.timeout(PATIENCE),
  });
  if (response.status === 404) return [];
  if (!response.ok) throw new Error(`The dictionary answered ${response.status}`);
  const { en = [] } = Answer.parse(await response.json());
  return en
    .map((entry) => ({
      part: entry.partOfSpeech.toLowerCase(),
      meanings: entry.definitions.map((d) => meaningIn(d.definition)).filter((m) => m.text !== ""),
    }))
    .filter((entry) => entry.meanings.length > 0);
}

/** The words of a definition, which comes as a piece of a web page. Nothing in it is ever run or shown as one. */
function meaningIn(html: string): Meaning {
  const { body } = new DOMParser().parseFromString(html, "text/html");
  for (const el of body.querySelectorAll("style, script, sup, ul, ol, dl")) el.remove();
  const tidy = (text: string | null) => (text ?? "").replace(/\s+/g, " ").trim();
  const text = tidy(body.textContent);
  const link = body.querySelector(".form-of-definition-link");
  const of = link ? tidy(link.textContent) : null;
  return { text, of: of || null, how: of ? text.slice(0, text.indexOf(of)).trim() : "" };
}
