import type { Guide, GuideEntry } from "./guide";
import { highlightsOf } from "./text";
import type { Note, Source } from "./types";

/** What to say between two chapters. Nothing here asks an AI: the guide has read the chapter already. */
export interface Recap {
  /** What happened, in a paragraph. Empty without a guide. */
  summary: string;
  /** The people who came up for the first time, those the chapter says most about first. */
  met: GuideEntry[];
  /** The latest about people who were known before. */
  changed: { entry: GuideEntry; text: string }[];
  /** What the reader highlighted or wrote, in the order of the book. */
  kept: { id: string; quote: string; text: string }[];
}

/** How many people have something new said about them. */
const CHANGES = 2;

/** Looks back at a chapter, as far as the reader's guide goes. */
export function recapOf(guide: Guide, notes: Note[], chapter: number): Recap {
  const said = (e: GuideEntry) => e.facts.filter((f) => f.chapter === chapter);
  const first = (e: GuideEntry) => Math.min(...e.names.map((n) => n.chapter));
  const people = guide.characters
    .filter((e) => first(e) === chapter || said(e).length > 0)
    .sort((a, b) => said(b).length - said(a).length);
  const found = (e: GuideEntry) => guide.reveals.filter((r) => r.chapter === chapter && r.entryId === e.id).at(-1);
  const changed = people
    .filter((e) => first(e) < chapter)
    // Who someone turns out to be matters more than anything else about them.
    .sort((a, b) => Number(!!found(b)) - Number(!!found(a)))
    .slice(0, CHANGES)
    .map((entry) => {
      const reveal = found(entry);
      const text = reveal ? `${reveal.from} and ${reveal.into} are the same.` : said(entry).at(-1)!.text;
      return { entry, text };
    });

  const here = (s: Pick<Source, "chapter">) => s.chapter === chapter;
  const kept = notes
    .flatMap((note) => {
      const at = note.quote ? highlightsOf(note).find(here) : !note.loose && here(note) ? note : undefined;
      return at ? [{ id: note.id, quote: at.quote, text: note.text, start: at.start }] : [];
    })
    .sort((a, b) => a.start - b.start)
    .map(({ start: _, ...rest }) => rest);

  return {
    summary: guide.story.find(here)?.text ?? "",
    met: people.filter((e) => first(e) === chapter),
    changed,
    kept,
  };
}

/** Whether there's anything to stop for. */
export const worthPausing = ({ summary, met, changed, kept }: Recap) =>
  !!summary || met.length + changed.length + kept.length > 0;
