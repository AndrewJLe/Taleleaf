import { z } from "zod";

/** Everything Claude is given to answer from. All of it is from pages the reader has read. */
export const AskRequest = z.object({
  question: z.string().min(1).max(2000),
  about: z.string().max(3000),
  passages: z.string().max(20_000),
  guide: z.string().max(10_000),
  story: z.string().max(10_000),
  earlier: z.array(z.object({ question: z.string(), answer: z.string() })).max(3),
});

export const AskAnswer = z.object({
  answer: z.string().describe("Plain text, without quote marks around the whole answer"),
  quotes: z.array(z.string()).describe("Up to three exact quotes from the passages that support the answer"),
});

export type AskRequest = z.infer<typeof AskRequest>;
export type AskAnswer = z.infer<typeof AskAnswer>;
