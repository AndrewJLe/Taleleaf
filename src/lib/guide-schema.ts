import { z } from "zod";

/** What is sent for one stretch of a chapter. */
export interface GuideRequest {
  passage: string;
  known: {
    id: string;
    kind: "character" | "place";
    names: string[];
    /** For someone known only by a description: where they were, and the last thing they did. */
    seen?: string;
  }[];
}

/** What the model answers with. Nothing here is trusted until guide.ts has checked it against the book. */
export const GuideAnswer = z.object({
  entries: z.array(
    z.object({
      id: z.string().describe('The id from the known list if this is one of them, otherwise "new1", "new2" and so on'),
      kind: z.enum(["character", "place"]),
      name: z.string().describe("The fullest name the passage gives, or a short description if it gives none"),
      named: z.boolean().describe('True for a real name, false for a description or a bare title, like "the captain"'),
      facts: z.array(
        z.object({
          fact: z.string().describe("One short sentence"),
          quote: z.string().describe("The exact words in the passage that show it, copied letter for letter"),
        }),
      ),
    }),
  ),
  same: z
    .array(
      z.object({
        first: z.string().describe("The id of one entry, known or new"),
        second: z.string().describe("The id of the other"),
        quotes: z.array(z.string()).describe("One to four exact quotes that together show it, in order"),
      }),
    )
    .describe("Entries that this passage shows to be one and the same"),
  summary: z.string().describe("One or two sentences on what happens in the passage"),
});

/** A second, separate look at whether two entries are the same. */
export interface SameRequest {
  first: { name: string; facts: string[] };
  second: { name: string; facts: string[] };
  text: string;
  lines: string[];
}

const sex = z.enum(["man", "woman", "neither", "unclear"]);

export const SameAnswer = z.object({
  first: sex.describe("What the text calls or shows the first to be"),
  second: sex.describe("The same for the second"),
  otherReading: z.string().describe('The most reasonable reading in which they are different, or "None"'),
  same: z.boolean().describe("True only if no reasonable reading has them as different"),
});

export type GuideAnswer = z.infer<typeof GuideAnswer>;
export type SameAnswer = z.infer<typeof SameAnswer>;

/** Whether the second look holds up. A yes doesn't count if it also says that one is a man and the other a woman. */
export function agreed({ first, second, same }: SameAnswer): boolean {
  const clash = first !== second && [first, second].every((s) => s === "man" || s === "woman");
  return same && !clash;
}

/** What the guide has learned lately, for working out who people are and how they're connected. */
export interface DetailRequest {
  entries: { id: string; kind: "character" | "place"; names: string[]; role?: string }[];
  ties: { a: string; b: string; text: string }[];
  /** Facts and summaries, each about someone or somewhere, or about nobody in particular. */
  facts: { id?: string; text: string }[];
}

const shown = z.array(z.number()).describe("The numbers of the one to three facts that show it");

export const DetailAnswer = z.object({
  roles: z.array(z.object({ id: z.string(), role: z.string().describe("Two to eight words"), facts: shown })),
  ties: z.array(
    z.object({
      a: z.string().describe("The id of one person"),
      b: z.string().describe("The id of the other"),
      tie: z.string().describe("One short sentence that uses both their names"),
      facts: shown,
    }),
  ),
  seen: z
    .array(z.object({ id: z.string(), place: z.string().describe("The id of a place"), facts: shown }))
    .describe("The last place each person was, if the facts say"),
  died: z.array(z.object({ id: z.string(), facts: shown })).describe("Anyone the facts say for certain is dead"),
});
export type DetailAnswer = z.infer<typeof DetailAnswer>;
