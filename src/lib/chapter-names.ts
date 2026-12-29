/**
 * Chapter names can be spoilers ("The Death of…"), so ones you haven't reached show
 * only a number. Numbers are written the way the reader likes, whatever the book uses.
 */

export const NUMBERS = ["roman", "digits", "words"] as const;
export type Numbers = (typeof NUMBERS)[number];

const ONES =
  "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(
    " ",
  );
const TENS = "- - twenty thirty forty fifty sixty seventy eighty ninety".split(" ");
const ROMAN: [number, string][] = [
  [100, "C"],
  [90, "XC"],
  [50, "L"],
  [40, "XL"],
  [10, "X"],
  [9, "IX"],
  [5, "V"],
  [4, "IV"],
  [1, "I"],
];
/** Higher numbers than this are more likely to be a year or part of a name. */
const MOST = 399;

function roman(n: number): string {
  let left = n;
  return ROMAN.map(([value, letters]) => {
    const times = Math.floor(left / value);
    left -= times * value;
    return letters.repeat(times);
  }).join("");
}

function words(n: number): string {
  if (n < 20) return ONES[n]!;
  if (n < 100) return TENS[Math.floor(n / 10)]! + (n % 10 ? `-${ONES[n % 10]}` : "");
  return `${ONES[Math.floor(n / 100)]} hundred${n % 100 ? ` and ${words(n % 100)}` : ""}`;
}

const VALUES = new Map<string, number>();
for (let n = 1; n <= MOST; n++) {
  for (const name of [String(n), roman(n), words(n), words(n).replace("-", " "), words(n).replace(" and", "")]) {
    VALUES.set(name.toLowerCase(), n);
  }
}

export function writeNumber(n: number, as: Numbers): string {
  if (as === "digits" || n > MOST) return String(n);
  if (as === "roman") return roman(n);
  const name = words(n);
  return name[0]!.toUpperCase() + name.slice(1);
}

/** Kinds of page whose name gives nothing away. */
const PLAIN =
  /^(prologue|epilogue|prelude|interlude|intermission|coda|foreword|preface|introduction|afterword|postscript|dedication|epigraph|acknowledge?ments?|(table of )?contents|title ?page|half ?title|imprint|copyright|colophon|uncopyright|about the authors?|also by|praise|maps?|appendix|appendices|glossary|index|(foot|end)?notes|bibliography|dramatis personae|cast of characters)\b/i;
const NUMBERED = /^(chapter|part|book|volume|section|letter|act|scene|canto|stave)\s+(.+)$/i;

interface Parsed {
  unit: string;
  number: number;
  name: string;
}

/** Splits "Chapter IV: The Storm" into its parts. Null if it isn't numbered. */
function parse(title: string, expected: number): Parsed | null {
  const [, unit, after] = NUMBERED.exec(title) ?? [];
  const rest = after ?? title;
  // The longest number first, so that "Twenty-One" isn't read as "Twenty".
  const tokens = [...rest.matchAll(/[a-z0-9]+/gi)].slice(0, 5);
  for (let count = tokens.length; count > 0; count--) {
    const last = tokens[count - 1]!;
    const end = last.index + last[0].length;
    const written = rest.slice(0, end).toLowerCase();
    const number = VALUES.get(written);
    if (!number) continue;
    const [gap = "", name = ""] = [
      /^[\s:.,)\-–—]*/.exec(rest.slice(end))?.[0],
      rest.slice(end).replace(/^[\s:.,)\-–—]+/, ""),
    ];
    // "I Am Born" isn't chapter one, but "1 The Boy" is if it comes when chapter one should.
    const clear = !name || /[:.,)\-–—]/.test(gap) || (/^\d+$/.test(written) && number === expected);
    if (!clear && !unit) continue;
    return { unit: unit ? unit[0]!.toUpperCase() + unit.slice(1).toLowerCase() : "Chapter", number, name };
  }
  return null;
}

/** What a story opens with when it isn't Chapter 1. */
const OPENING = /^(the )?(prologue|prelude|overture|proem)\b/i;
/** Pages before a story, by name. An introduction is about the book, and often gives it away. */
const BEFORE =
  /^((the )?(cover|half ?title|title ?page|imprint|copyright|colophon|dedication|epigraph|foreword|preface|introduction|introductory|contents|table of contents|acknowledge?ments?|dramatis personae|(cast|list) of characters|(principal )?characters|maps?|illustrations|list of (maps|illustrations)|praise|also by|other books by|about the authors?)\b|(an? )?(author|editor|translator|publisher)[’']?s?[’']? (note|preface|foreword|introduction)\b|(a )?notes? (on|about|from)\b)/i;
/** The most of a book, as a share of its length, that can come before the story. */
const MOST_BEFORE = 0.25;

/**
 * The chapter a story starts with: its prologue if it has one, or else Chapter 1. In a book that names neither,
 * it's the first that doesn't sound like something else.
 */
export function storyStart(titles: string[], lengths: number[]): number {
  const total = lengths.reduce((a, b) => a + b, 0);
  let before = 0;
  for (const [i, raw] of titles.entries()) {
    const title = raw.trim();
    if (before > total * MOST_BEFORE) break;
    if (OPENING.test(title) || parse(title, 1)?.number === 1) return i;
    before += lengths[i] ?? 0;
  }
  const first = titles.findIndex((title) => !BEFORE.test(title.trim()));
  return Math.max(0, first);
}

/** What to call each chapter, for a reader whose marker is in the given chapter. */
export function chapterNames(titles: string[], bookTitle: string, reached: number, as: Numbers): string[] {
  let last = 0;
  const parsed = titles.map((title) => {
    const found = parse(title.trim(), last + 1);
    if (found?.unit === "Chapter") last = found.number;
    return found;
  });
  const numbered = parsed.some((p) => p?.unit === "Chapter");
  let count = 0;
  return titles.map((raw, i) => {
    const title = raw.trim();
    const part = parsed[i];
    const plain = PLAIN.exec(title)?.[0];
    const own = title.toLowerCase() === bookTitle.trim().toLowerCase();
    const counted = !part && title && !plain && !own;
    if (counted) count++;
    if (part) {
      const label = `${part.unit} ${writeNumber(part.number, as)}`;
      return i <= reached && part.name ? `${label}: ${part.name}` : label;
    }
    if (!title) return `Section ${i + 1}`;
    if (i <= reached || own) return title;
    if (plain) return plain;
    // A book that only names its chapters still has a first, second and third.
    return numbered ? "Name hidden" : `Chapter ${writeNumber(count, as)}`;
  });
}
