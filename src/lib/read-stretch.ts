import type { z } from "zod";
import type { Task } from "./ai/ask-ai";
import { addDetails, detailsFor, undetailed } from "./details";
import { costOf, draft, isWorthReading, type Join, knownFor, settle, type Stretch } from "./guide";
import { agreed } from "./guide-schema";
import { DETAILS } from "./prompts/details";
import { GUIDE } from "./prompts/guide";
import { SAME } from "./prompts/same";
import { chapterText } from "./text";
import type { Chapter, GuidePart, Tokens } from "./types";

export type Ask = <In, Out extends z.ZodType>(
  task: Task<In, Out>,
  input: In,
) => Promise<{ answer: z.infer<Out> | null; tokens: Tokens }>;

const NOTHING = { entries: [], same: [], summary: "" };

/**
 * Does the next piece of work on a guide, and gives the part to save. That's either a new part, for the next
 * stretch of the book, or an earlier one that has yet to have its details worked out.
 */
export async function readNext(
  bookId: string,
  stretches: Stretch[],
  chapters: Chapter[],
  parts: GuidePart[],
  ask: Ask,
): Promise<GuidePart> {
  const waiting = undetailed(parts, stretches);
  if (waiting) return detail(parts, waiting, ask);
  const index = parts.length;
  const part = await readStretch({ ...stretches[index]!, index, bookId }, chapters, parts, ask);
  const all = [...parts, part];
  const group = undetailed(all, stretches);
  return group ? detail(all, group, ask) : part;
}

/** Works out roles, connections and the like from the facts in some parts. */
async function detail(parts: GuidePart[], group: GuidePart[], ask: Ask): Promise<GuidePart> {
  const last = group.at(-1)!;
  const asked = detailsFor(parts, group);
  if (!asked) return { ...last, ties: [] };
  const { answer, tokens } = await ask(DETAILS, asked.request);
  const part = answer ? addDetails(parts, group, asked, answer) : { ...last, ties: [] };
  return { ...part, tokens: add(last.tokens, tokens) };
}

/** Has the AI read one stretch of a book, and gives what it adds to the guide. */
async function readStretch(
  stretch: Stretch & { index: number; bookId: string },
  chapters: Chapter[],
  parts: GuidePart[],
  ask: Ask,
): Promise<GuidePart> {
  const chapter = chapters[stretch.chapter]!;
  const passage = chapterText(chapter).slice(stretch.start, stretch.end);
  if (!isWorthReading(chapters, stretch)) return draft(NOTHING, stretch, chapters, parts, { input: 0, output: 0 }).part;
  const { answer, tokens } = await ask(GUIDE, { passage, known: knownFor(parts, passage) });
  const { part, joins } = draft(answer ?? NOTHING, stretch, chapters, parts, tokens);
  return { ...(await prove(part, joins, ask)), ...(!answer && { skipped: true }) };
}

/** Gets a second opinion on each join, and keeps those that hold up. */
async function prove(part: GuidePart, joins: Join[], ask: Ask): Promise<GuidePart> {
  const proven: Join[] = [];
  let { tokens } = part;
  for (const join of joins) {
    const second = await ask(SAME, join.question);
    if (second.answer && agreed(second.answer)) proven.push(join);
    tokens = add(tokens, second.tokens);
  }
  return settle({ ...part, tokens }, proven);
}

export function add(a: Tokens, b: Tokens): Tokens {
  return { input: a.input + b.input, output: a.output + b.output, cost: costOf([{ tokens: a }, { tokens: b }]) };
}
