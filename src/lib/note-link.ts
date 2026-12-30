import type { Note, Place } from "./types";

/**
 * What a note without a passage goes with: the page it was written on, that page's chapter, both or neither. It
 * always keeps one place in the book, which is what either of them is about.
 */

/** Which of them are ticked. */
export interface Links {
  page: boolean;
  chapter: boolean;
}

export interface NoteLink extends Links {
  /** What to call the page. */
  where: string;
  /** What to call the chapter, which can depend on whether the page is ticked. Missing if there's no choice about it. */
  chapterName?: (page: boolean) => string;
}

export const withChapter = (note: Pick<Note, "about" | "inChapter" | "chapter">, chapter: number) =>
  note.about?.kind === "chapter" ? note.about.chapter === chapter : !!note.inChapter && note.chapter === chapter;

/** Whether it goes with nowhere in the book. */
export const unlinked = (note: Note) =>
  !note.quote && !!note.loose && !note.inChapter && note.about?.kind !== "chapter";

/** What to offer for a new note. */
export const newLink = (
  { page, chapter }: Links,
  here: number,
  chapterLabel: (chapter: number) => string,
): NoteLink => ({
  page,
  chapter,
  where: "current page",
  chapterName: () => chapterLabel(here),
});

/** What to offer when a note is changed. One about a passage always goes with that. */
export function linkOf(note: Note, here: number, chapterLabel: (chapter: number) => string): NoteLink | undefined {
  if (note.quote) return undefined;
  const placed = !note.loose || !!note.inChapter;
  return {
    page: !note.loose,
    chapter: !!note.inChapter,
    where: note.loose ? "current page" : `its page in ${chapterLabel(note.chapter)}`,
    // On a chapter's own page it's there already.
    ...(note.about?.kind !== "chapter" && {
      chapterName: (page: boolean) => chapterLabel(placed && !(page && note.loose) ? note.chapter : here),
    }),
  };
}

/** What to save for it. A note that's newly linked goes with the page being read. */
export function linkChange(note: Note, { page, chapter }: Links, { chapter: at, offset }: Place): Partial<Note> {
  if (note.quote) return {};
  const moves = note.loose && (page || (chapter && !note.inChapter));
  return {
    loose: page ? undefined : true,
    inChapter: chapter ? true : undefined,
    ...(moves && { chapter: at, start: offset, end: offset }),
  };
}

/** The same for a new note, leaving out what isn't so. */
export const linksOf = ({ page, chapter }: Links): Pick<Note, "loose" | "inChapter"> => ({
  ...(!page && { loose: true }),
  ...(chapter && { inChapter: true }),
});

/** What the way to a note's place is called. Without a passage, that's only a chapter. */
export const goingTo = (
  { quote, chapter }: Pick<Note, "quote" | "chapter">,
  chapterLabel: (chapter: number) => string,
) => (quote ? "Go to passage" : `Go to ${chapterLabel(chapter)}`);
