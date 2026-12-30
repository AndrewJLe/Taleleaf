import type { Color } from "./colors";
import { highlightsOf } from "./text";
import type { Note } from "./types";

/**
 * A passage that's tagged before it has a colour is highlighted in its tag's. The highlight then keeps the tag's
 * id in place of a colour's, so that it follows the tag when that's given another colour.
 */

const START = "tag.";
export const tagColor = (id: string): Color => `${START}${id}`;
/** The tag that a highlight has its colour from, if it does. */
export const tagIn = (color: Color | undefined) => (color?.startsWith(START) ? color.slice(START.length) : undefined);

export const newerTags = (tags: string[] | undefined, more: string[]) => [...new Set([...(tags ?? []), ...more])];

/** What to change on a note for it to have these tags. A highlight colour that the reader chose stays. */
export function tagging(note: Note, tags: string[]): Partial<Note> {
  const [first] = tags;
  const paint = (color: Color | undefined) => {
    const from = tagIn(color);
    const free = color === undefined || (from !== undefined && !tags.includes(from));
    return free ? (first === undefined ? undefined : tagColor(first)) : color;
  };
  const highlights = highlightsOf(note);
  return {
    tags: first === undefined ? undefined : tags,
    ...(highlights.length > 0 && { color: paint(note.color) }),
    ...(note.more && { more: note.more.map((h) => ({ ...h, color: paint(h.color) })) }),
  };
}
