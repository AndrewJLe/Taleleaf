import { ALL_COLORS, type Color, OLD_SHADES } from "./colors";
import { newerTags } from "./tag-color";
import type { HighlightTheme, Note, NoteTag, Shade, Tag } from "./types";

/**
 * Highlight colours used to have names that readers could change, which did the same job as tags. Now a colour
 * is only how a highlight looks, and what it means is a tag. This is what a colour is called, for describing
 * it, and how names from before turn into tags.
 */

const HUES: [number, string][] = [
  [14, "Red"],
  [42, "Orange"],
  [66, "Yellow"],
  [95, "Lime"],
  [165, "Green"],
  [195, "Teal"],
  [228, "Blue"],
  [255, "Indigo"],
  [300, "Purple"],
  [345, "Pink"],
  [361, "Red"],
];

/** What anyone would call a colour. */
export function hueName([h, s, l]: Shade): string {
  if (l > 94) return "White";
  if (s < 12) return l < 20 ? "Black" : "Gray";
  const hue = HUES.find(([to]) => h < to)![1];
  if (hue === "Orange" && (s < 50 || l < 45)) return l < 25 ? "Dark brown" : "Brown";
  return l < 30 ? `Dark ${hue.toLowerCase()}` : hue;
}

/** Names that nobody chose, so they don't say anything about what's marked with them. */
const GIVEN = new Set([...ALL_COLORS, "fern", "moss", "birch", "bark", "night", "plum", "new color"]);

/** The colours that a reader had named. */
export function namedColors(themes: HighlightTheme[], tags: Tag[]): { id: Color; name: string; shade: Shade }[] {
  const all = [
    ...themes.flatMap((t) => t.inks),
    // The usual ones were kept apart, until their theme was changed.
    ...tags.filter((t) => !themes.some((theme) => theme.inks.some((i) => i.id === t.id))),
  ];
  return all.flatMap((ink) => {
    const name = (ink.name ?? "").trim();
    const shade = ("shade" in ink && ink.shade) || OLD_SHADES[ink.id];
    return name && shade && !GIVEN.has(name.toLowerCase()) ? [{ id: ink.id, name: name.slice(0, 30), shade }] : [];
  });
}

/**
 * The tags that those names become, in each book that has highlights in them, and the notes with their new tags.
 * The ids are the same on every device, so that doing this on two of them doesn't make everything twice.
 */
export function namesToTags(
  colors: ReturnType<typeof namedColors>,
  notes: Note[],
  known: NoteTag[],
  now: number,
): { tags: NoteTag[]; notes: Note[] } {
  const all = [...known];
  const changed: Note[] = [];
  for (const note of notes) {
    const used = [note, ...(note.more ?? [])].filter((h) => h.quote).map((h) => h.color);
    const ids = colors
      .filter((c) => used.includes(c.id))
      .map(({ id, name, shade }) => {
        const same = all.find((t) => t.bookId === note.bookId && t.name.toLowerCase() === name.toLowerCase());
        if (same) return same.id;
        const tag = { id: `${note.bookId}.${id}`, bookId: note.bookId, name, shade, changedAt: now };
        all.push(tag);
        return tag.id;
      });
    if (ids.length > 0) changed.push({ ...note, tags: newerTags(note.tags, ids) });
  }
  return { tags: all.slice(known.length), notes: changed };
}
