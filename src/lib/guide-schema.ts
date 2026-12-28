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

export const SameAnswer = z.object({
  otherReading: z.string().describe('The most reasonable reading in which they are different, or "None"'),
  same: z.boolean().describe("True only if no reasonable reading has them as different"),
});

export type SameAnswer = z.infer<typeof SameAnswer>;
export type GuideAnswer = z.infer<typeof GuideAnswer>;
