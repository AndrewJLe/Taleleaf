import { closest, findQuotes, type Piece, readSoFar } from "./ask";
import type { Color } from "./colors";
import { addNote, db } from "./db";
import { type Guide, mentions } from "./guide";
import { overBy } from "./limits";
import { highlightsOf, inBookOrder, sameWords, withHighlights, wordsOf } from "./text";
import type { TidyAnswer, TidyRequest } from "./tidy-schema";
import type { Chapter, Note, Place, Source, Subject, Suggestion } from "./types";

/**
 * Tidying up notes.
 *
 * The AI only suggests. The reader's notes change when they accept something, and
 * each change can be undone. Combining leaves one note, and the reader decides which
 * highlights it keeps. A highlight without a note is there for the reader's own
 * reasons, so a suggestion may attach it to a note but never removes it.
 *
 * Notes are sent with the scenes they're about, since a note may say "the old woman"
 * where another uses her name, and only the book shows whether they're the same.
 */

const NOTES_LENGTH = 30_000;
/** As much of one note as is sent. */
const NOTE_LENGTH = 10_000;
const FACTS_LENGTH = 8000;
const SCENES_LENGTH = 24_000;
/** About a page. A note made without selecting text only knows which page it was written on. */
const PAGE_LENGTH = 1500;

export interface Prepared {
  request: TidyRequest;
  notes: Map<string, Note>;
  facts: Map<string, Place>;
  scenes: Piece[];
  /** Notes that didn't fit. */
  left: number;
}

/** The notes that can be tidied: all those from pages that have been read. */
export function readNotes(notes: Note[], hasRead: (place: Place) => boolean): Note[] {
  return notes.filter((n) =>
    [n, ...highlightsOf(n)].every(({ chapter, start }) => hasRead({ chapter, offset: start })),
  );
}

export function prepareTidy(
  all: Note[],
  guide: Guide,
  chapters: Chapter[],
  marker: Place,
  chapterTitle: (chapter: number) => string,
): Prepared {
  // If there are too many to send, the latest matter most.
  const fits: Note[] = [];
  let room = NOTES_LENGTH;
  for (const note of [...all].sort((a, b) => b.createdAt - a.createdAt)) {
    room -= note.text.length + quoteFor(note).length + 60;
    if (room < 0 || fits.length === 200) break;
    fits.push(note);
  }
  const notes = new Map(inBookOrder(fits).map((note, i) => [`n${i + 1}`, note]));

  const facts = new Map<string, Place>();
  const listed: TidyRequest["facts"] = [];
  let space = FACTS_LENGTH;
  for (const entry of [...guide.characters, ...guide.places]) {
    if (!fits.some((note) => mentions(note, entry, "any"))) continue;
    for (const fact of entry.facts.slice(0, 12)) {
      space -= fact.text.length + entry.name.length + 8;
      if (space < 0 || listed.length === 200) break;
      const id = `f${listed.length + 1}`;
      const aka = entry.alsoKnownAs.length > 0 ? ` (also called ${entry.alsoKnownAs.join(", ")})` : "";
      listed.push({ id, about: `${entry.name}${aka}`, text: fact.text });
      facts.set(id, { chapter: fact.chapter, offset: Math.max(0, fact.at - 1) });
    }
  }

  const scenesFor = findScenes(fits, guide, chapters, marker);
  const scenes = [...new Set([...scenesFor.values()].flat())].sort(
    (a, b) => a.chapter - b.chapter || a.start - b.start,
  );
  const sceneId = (piece: Piece) => `s${scenes.indexOf(piece) + 1}`;
  return {
    notes,
    facts,
    scenes,
    left: all.length - fits.length,
    request: {
      notes: [...notes].map(([id, n]) => ({
        id,
        chapter: chapterTitle(n.chapter),
        quote: quoteFor(n),
        text: n.text.slice(0, NOTE_LENGTH),
        scenes: (scenesFor.get(n) ?? []).map(sceneId),
      })),
      scenes: scenes.map((s) => ({ id: sceneId(s), chapter: chapterTitle(s.chapter), text: s.text.trim() })),
      facts: listed,
    },
  };
}

/** A note's highlights, cut short if they're long. The scenes hold the rest. */
function quoteFor(note: Note): string {
  return highlightsOf(note)
    .slice(0, 5)
    .map((h) => h.quote.slice(0, 300))
    .join(" / ");
}

/** The parts of the book each note is about: the page it's on, and where its chapter best matches its words. */
function findScenes(notes: Note[], guide: Guide, chapters: Chapter[], marker: Place): Map<Note, Piece[]> {
  const pieces = readSoFar(chapters, marker);
  const entries = [...guide.characters, ...guide.places];
  const wanted = notes.map((note) => {
    const chapter = pieces.filter((p) => p.chapter === note.chapter);
    const spots = note.quote ? highlightsOf(note) : [{ ...note, end: note.start + PAGE_LENGTH }];
    const here = pieces.filter((p) =>
      spots.some((s) => p.chapter === s.chapter && p.end > s.start && p.start < Math.max(s.end, s.start + PAGE_LENGTH)),
    );
    const names = entries.filter((e) => mentions(note, e, "any")).flatMap((e) => [e.name, ...e.alsoKnownAs]);
    const said = closest(chapter, `${wordsOf(note)} ${names.join(" ")}`, 3);
    // The words are the better guide, since a note is often written a page or two later.
    return [...new Set([...said.slice(0, 1), ...here.slice(0, 3), ...said.slice(1)])];
  });
  // Give each note its best scene before giving any note its second.
  const found = new Map(notes.map((note) => [note, [] as Piece[]]));
  const taken = new Set<Piece>();
  let room = SCENES_LENGTH;
  for (let rank = 0; rank < Math.max(0, ...wanted.map((w) => w.length)); rank++) {
    notes.forEach((note, i) => {
      const piece = wanted[i]![rank];
      if (!piece || (!taken.has(piece) && piece.text.length > room)) return;
      if (!taken.has(piece)) room -= piece.text.length;
      taken.add(piece);
      found.get(note)!.push(piece);
    });
  }
  return found;
}

/** The same suggestion always has the same key, so one that's been refused doesn't come back. */
export function keyOf(s: Suggestion): string {
  // A combined note is about its words. If they change, it's a new suggestion.
  if (s.kind === "combine")
    return `combine:${s.notes
      .map((n) => `${n.id}=${n.text}`)
      .sort()
      .join("|")}`;
  if (s.kind === "link") return `link:${[...s.notes].sort().join("|")}`;
  return `fill:${s.note}:${s.source.chapter}:${s.source.offset}`;
}

/** Turns an answer into suggestions, dropping any that don't hold up. */
export function toSuggestions(answer: TidyAnswer, prepared: Prepared, safe: (text: string) => boolean): Suggestion[] {
  const { notes, facts, scenes } = prepared;
  /** The lines that show who the notes are about. Null if the AI gave some, but they aren't in the book. */
  const prove = (quotes: string[]) => {
    const proof = findQuotes(quotes.slice(0, 4), scenes);
    return quotes.length > 0 && proof.length === 0 ? null : proof;
  };
  const find = (ids: string[]) => [...new Set(ids)].map((id) => notes.get(id));
  const found: Suggestion[] = [];
  const combined = new Set<Note>();

  for (const { notes: ids, text, why, quotes } of answer.combine) {
    const proof = prove(quotes);
    const picked = find(ids);
    if (!proof || picked.length < 2 || !text.trim() || !safe(text)) continue;
    // Each note can only be combined once.
    if (!picked.every((n) => n !== undefined && !combined.has(n))) continue;
    const real = picked as Note[];
    const withWords = real.filter((n) => n.text);
    // Highlights without a note are the reader's own business until there's a note to attach them to.
    if (withWords.length === 0) continue;
    // The AI only saw the start of a note this long, so what it wrote would leave out the rest.
    if (withWords.length > 1 && withWords.some((n) => n.text.length > NOTE_LENGTH)) continue;
    // One long note about someone who's in every chapter would help nobody.
    if (why === "same subject" && new Set(real.map((n) => n.chapter)).size > 1) continue;
    real.forEach((n) => combined.add(n));
    found.push({
      kind: "combine",
      notes: real.map((n) => ({ id: n.id, text: n.text })),
      text: withWords.length === 1 ? withWords[0]!.text : text.trim(),
      proof,
    });
  }
  for (const { notes: ids, why, quotes } of answer.link) {
    const proof = prove(quotes);
    const [a, b, ...rest] = find(ids);
    if (!proof || !a?.text || !b?.text || rest.length > 0 || !why.trim() || !safe(why)) continue;
    if (related(a, [b]).length > 0 || (combined.has(a) && combined.has(b))) continue;
    found.push({ kind: "link", notes: [a.id, b.id], why: why.trim(), proof });
  }
  for (const { note: id, fact, text } of answer.fill) {
    const note = notes.get(id);
    const source = facts.get(fact);
    if (!note?.text || !source || !text.trim() || !safe(text) || note.text.includes(text.trim())) continue;
    found.push({ kind: "fill", note: note.id, text: text.trim(), source });
  }
  const keys = found.map(keyOf);
  return found.filter((_, i) => keys.indexOf(keys[i]!) === i);
}

/** Whether a suggestion still makes sense after notes have been edited or deleted, or the marker moved. */
export function stillFits(s: Suggestion, notes: Note[], hasRead: (place: Place) => boolean): boolean {
  const get = (id: string) => notes.find((n) => n.id === id);
  if (s.kind !== "fill" && !(s.proof ?? []).every((p) => hasRead({ chapter: p.chapter, offset: p.end }))) return false;
  if (s.kind === "combine") {
    return s.notes.every((n) => get(n.id)?.text === n.text) && !overBy(s.text, ...s.notes.map((n) => n.text));
  }
  if (s.kind === "link") return s.notes.every((id) => get(id)?.text);
  const text = get(s.note)?.text;
  return Boolean(text) && !overBy(`${text}\n${s.text}`) && hasRead(s.source);
}

/** Notes linked to this one, from either side. */
export function related(note: Note, notes: Note[]): Note[] {
  return notes.filter((n) => n.id !== note.id && (note.related?.includes(n.id) || n.related?.includes(note.id)));
}

/** A change that was just made, with the notes it touched as they were and as they are. */
export interface Change {
  label: string;
  before: Note[];
  after: Note[];
}

/** Which highlights a combined note keeps: all of them, or one by its position in `allHighlights`. */
export type Keep = "all" | number;

/** Every different highlight in some notes, in book order. */
export function allHighlights(notes: Note[]): Source[] {
  const all = notes.flatMap(highlightsOf);
  return all
    .filter((h, i) => all.findIndex((other) => sameWords(h, other)) === i)
    .sort((a, b) => a.chapter - b.chapter || a.start - b.start);
}

/** What notes say together when they're combined as they are. */
export function together(notes: Note[]): string {
  return inBookOrder(notes)
    .map((n) => n.text)
    .filter(Boolean)
    .join("\n\n");
}

/** Some words in quote marks, cut short if they're long. */
export function brief(text: string): string {
  const line = text.replace(/\s+/g, " ").trim();
  return `“${line.length > 40 ? `${line.slice(0, 38).trimEnd()}…` : line}”`;
}

/** Deletes notes, along with their highlights. */
export async function remove(notes: Note[]): Promise<Change> {
  await db.notes.bulkDelete(notes.map((n) => n.id));
  const [first] = notes;
  const label =
    notes.length > 1
      ? `Deleted ${notes.length} notes`
      : first!.text
        ? `Deleted the note ${brief(first!.text)}`
        : `Removed the highlight on ${brief(first!.quote)}`;
  return { label, before: notes, after: [] };
}

/** Changes the colour of one of a note's highlights. */
export async function recolor(note: Note, at: Source, color: Color): Promise<void> {
  const highlights = highlightsOf(note).map((h) => (sameWords(h, at) ? { ...h, color } : h));
  await db.notes.put(withHighlights(note, highlights));
}

/** Makes notes small tabs beside the text, or opens them again. */
export async function tuck(notes: Note[], tucked: boolean): Promise<void> {
  await db.notes.bulkUpdate(
    notes.map(({ id }) => ({ key: id, changes: { tucked: tucked ? (true as const) : undefined } })),
  );
}

/** Puts a passage with the notes about someone or somewhere, highlighting it if it wasn't already. */
export async function assign(
  bookId: string,
  passage: Source,
  about: Extract<Subject, { name: string }>,
  note?: Note,
): Promise<Change> {
  const label = `Added to ${about.name.replace(/^(The|An?) /, (word) => word.toLowerCase())}`;
  if (!note) return { label, before: [], after: [await addNote({ bookId, ...passage, text: "", about })] };
  const after = { ...note, about };
  await db.notes.put(after);
  return { label, before: [note], after: [after] };
}

/** Takes a highlight off the page. Its note goes too, unless that has other highlights. */
export async function removeHighlight(note: Note, at: Source): Promise<Change> {
  const others = highlightsOf(note).filter((h) => !sameWords(h, at));
  if (others.length === 0) {
    const change = await remove([note]);
    return note.text ? { ...change, label: `Deleted the highlight and its note ${brief(note.text)}` } : change;
  }
  const after = withHighlights(note, others);
  await db.notes.put(after);
  return { label: `Removed the highlight on ${brief(at.quote)}`, before: [note], after: [after] };
}

/** Turns some notes into one. Fails if any has changed since the reader saw them, or if it would be too long. */
export async function combine(notes: { id: string; text: string }[], text: string, keep: Keep): Promise<Change> {
  return db.transaction("rw", db.notes, async () => {
    const ids = notes.map((n) => n.id);
    const before = (await db.notes.bulkGet(ids)).filter((n) => n !== undefined);
    if (before.length !== ids.length || notes.some((n, i) => before[i]!.text !== n.text)) {
      throw new Error("One of these notes has changed");
    }
    if (overBy(text, ...before.map((n) => n.text))) throw new Error("Together these notes are too long");
    const highlights = allHighlights(before);
    const kept = keep === "all" ? highlights : highlights.slice(keep, keep + 1);
    // The combined note takes the place of the first one.
    const ordered = inBookOrder(before);
    const base = ordered.find((n) => n.quote) ?? ordered.find((n) => !n.loose) ?? ordered[0]!;

    // Links to and from the notes that go away move to the one that stays.
    const linked = await db.notes
      .filter((n) => n.bookId === base.bookId && !!n.related?.some((id) => ids.includes(id)))
      .toArray();
    const links = new Set([...before.flatMap((n) => n.related ?? []), ...linked.map((n) => n.id)]);
    const tags = [...new Set(before.flatMap((n) => n.tags ?? []))];
    const after: Note = {
      ...withHighlights(base, kept),
      text,
      related: [...links].filter((id) => !ids.includes(id)),
      ...(tags.length > 0 && { tags }),
    };

    await db.notes.bulkDelete(ids);
    await db.notes.put(after);
    const into = text || kept[0]?.quote || "";
    return { label: `Combined ${before.length} notes into ${brief(into)}`, before, after: [after] };
  });
}

/** Makes a suggested change. */
export async function apply(s: Suggestion, keep: Keep = "all"): Promise<Change> {
  if (s.kind === "combine") return combine(s.notes, s.text, keep);
  return db.transaction("rw", db.notes, async () => {
    const ids = s.kind === "fill" ? [s.note] : s.notes;
    const before = (await db.notes.bulkGet(ids)).filter((n) => n !== undefined);
    if (before.length !== ids.length) throw new Error("A note in this suggestion is gone");
    const [first, second] = before;
    let label: string;
    if (s.kind === "fill") {
      await db.notes.update(first!.id, { text: `${first!.text}\n${s.text}` });
      label = `Added ${brief(s.text)} to your note ${brief(first!.text)}`;
    } else {
      await db.notes.update(first!.id, { related: [...(first!.related ?? []), second!.id] });
      label = `Linked ${brief(first!.text)} and ${brief(second!.text)}`;
    }
    const after = (await db.notes.bulkGet(ids)).filter((n) => n !== undefined);
    return { label, before, after };
  });
}
