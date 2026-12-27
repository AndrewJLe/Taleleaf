import { z } from "zod";

/** What the browser sends for one stretch of a chapter. */
export const GuideRequest = z.object({
  passage: z.string().min(1).max(40_000),
  known: z
    .array(z.object({ id: z.string(), kind: z.enum(["character", "place"]), names: z.array(z.string()) }))
    .max(400),
});

/** What the model answers with. Nothing here is trusted until guide.ts has checked it against the book. */
export const GuideAnswer = z.object({
  entries: z.array(
    z.object({
      id: z.string().describe('The id from the known list if this is one of them, otherwise "new"'),
      kind: z.enum(["character", "place"]),
      name: z.string().describe("The fullest name the passage gives, or a short description if it gives none"),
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
        first: z.string().describe("A known id"),
        second: z.string().describe("Another known id"),
        quote: z.string().describe("The exact words that reveal they are the same"),
      }),
    )
    .describe("Known entries that this passage reveals to be one and the same. Usually empty"),
  summary: z.string().describe("One or two sentences on what happens in the passage"),
});

export type GuideRequest = z.infer<typeof GuideRequest>;
export type GuideAnswer = z.infer<typeof GuideAnswer>;

export type GuideErrorCode = "no-key" | "bad-key" | "no-credit" | "not-local" | "busy" | "failed";
export type GuideResponse =
  { answer: GuideAnswer | null; tokens: { input: number; output: number } } | { error: GuideErrorCode };
