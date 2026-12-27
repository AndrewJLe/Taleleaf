import { z } from "zod";

/** What the browser sends for one stretch of a chapter. */
export const GuideRequest = z.object({
  passage: z.string().min(1).max(40_000),
  known: z
    .array(
      z.object({
        id: z.string(),
        kind: z.enum(["character", "place"]),
        names: z.array(z.string()),
        /** For someone known only by a description: where they were, and the last thing they did. */
        seen: z.string().optional(),
      }),
    )
    .max(400),
});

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
export const SameRequest = z.object({
  first: z.object({ name: z.string(), facts: z.array(z.string()) }),
  second: z.object({ name: z.string(), facts: z.array(z.string()) }),
  text: z.string().max(12_000),
  lines: z.array(z.string()).max(8),
});

export const SameAnswer = z.object({
  otherReading: z.string().describe('The most reasonable reading in which they are different, or "None"'),
  same: z.boolean().describe("True only if no reasonable reading has them as different"),
});

export type SameRequest = z.infer<typeof SameRequest>;
export type SameAnswer = z.infer<typeof SameAnswer>;
export type GuideRequest = z.infer<typeof GuideRequest>;
export type GuideAnswer = z.infer<typeof GuideAnswer>;
