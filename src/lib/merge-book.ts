import { canonical } from "./hash";
import { later, samePlace } from "./marker";
import type { Book, Place } from "./types";

/**
 * Puts together two copies of a book that were changed on different devices. sync.ts decides when.
 *
 * `base` is the copy both started from, which shows who changed what. Without it, there's only the time to go by.
 */

/** Where the reader is. It has a time of its own, so it doesn't depend on when anything else was changed. */
const READING = ["place", "marker", "lastReadAt"] as const;
/** What the reader has agreed to for the guide, which only makes sense together. */
const GUIDE = ["guideOn", "guideTo"] as const;

const same = (a: unknown, b: unknown) => canonical(a) === canonical(b);
const pick = (book: Book, keys: readonly string[]) =>
  Object.fromEntries(Object.entries(book).filter(([key]) => keys.includes(key)));

/** `mineLater` says whose change counts when both changed the same thing. */
export function mergeBooks(mine: Book, theirs: Book, base: Book | null, mineLater: boolean): Book {
  const apart = mine.lastReadAt !== theirs.lastReadAt;
  const grouped: readonly string[] = [...GUIDE, ...(apart ? READING : [])];
  // Looks at everything there is, as a newer version of the app may have added something.
  const single = [...new Set([...Object.keys(mine), ...Object.keys(theirs)])].filter((key) => !grouped.includes(key));
  const merged = {};
  for (const keys of [...single.map((key) => [key]), GUIDE]) {
    const [a, b] = [pick(mine, keys), pick(theirs, keys)];
    const from = base && pick(base, keys);
    const keepMine = from && same(b, from) ? true : from && same(a, from) ? false : mineLater;
    Object.assign(merged, keepMine ? a : b);
  }
  if (apart) Object.assign(merged, mergeReading(mine, theirs, base));
  return merged as Book;
}

function mergeReading(mine: Book, theirs: Book, base: Book | null): Pick<Book, (typeof READING)[number]> {
  const time = (book: Book) => book.lastReadAt ?? 0;
  const [last, other] = time(mine) > time(theirs) ? [mine, theirs] : [theirs, mine];
  const { place, lastReadAt } = last;
  // An older version of the app can send back a place from before the one that both had.
  const marker = base && time(other) > time(base) ? markerOf(last.marker, other.marker, base.marker) : last.marker;
  if (samePlace(marker, last.marker)) return { place, marker, lastReadAt };
  // It's news to both, and a book that's open only takes in what has a new time.
  return { place, marker, lastReadAt: time(last) + 1 };
}

/** The furthest of the two, unless someone chose to go back. */
function markerOf(last: Place, other: Place, base: Place): Place {
  if (samePlace(last, base)) return other;
  const back = [last, other].some((marker) => !samePlace(marker, base) && later(base, marker) === base);
  return back ? last : later(last, other);
}
