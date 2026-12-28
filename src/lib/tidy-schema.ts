import { z } from "zod";

export interface TidyRequest {
  notes: { id: string; chapter: string; quote: string; text: string; scenes: string[] }[];
  /** Parts of the book the notes are about. The reader has read all of it. */
  scenes: { id: string; chapter: string; text: string }[];
  facts: { id: string; about: string; text: string }[];
}

const QUOTES = z
  .array(z.string())
  .describe("If the notes call the same person or place different things, exact quotes that show it. Otherwise empty");

export const TidyAnswer = z.object({
  combine: z.array(
    z.object({
      notes: z.array(z.string()).describe("Ids of two or more notes"),
      text: z.string().describe("The combined note, in the reader's own words as far as possible"),
      why: z
        .enum(["overlap", "same subject"])
        .describe(
          '"overlap" if they repeat or continue each other, "same subject" if they are only about the same one',
        ),
      quotes: QUOTES,
    }),
  ),
  link: z.array(
    z.object({
      notes: z.array(z.string()).describe("Ids of exactly two notes"),
      why: z.string().describe("One short sentence on how they are connected"),
      quotes: QUOTES,
    }),
  ),
  fill: z.array(
    z.object({
      note: z.string().describe("The note's id"),
      fact: z.string().describe("The id of the fact it is missing"),
      text: z.string().describe("One short sentence to add to the note, saying only what the fact says"),
    }),
  ),
});

export type TidyAnswer = z.infer<typeof TidyAnswer>;
