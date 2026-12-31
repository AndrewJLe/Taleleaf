import { z } from "zod";

/** Everything the AI is given to answer from. All of it is from pages the reader has read. */
export interface AskRequest {
  question: string;
  about: string;
  passages: string;
  guide: string;
  story: string;
  earlier: { question: string; answer: string }[];
}

export const AskAnswer = z.object({
  answer: z.string().describe("Plain text, without quote marks around the whole answer"),
  quotes: z.array(z.string()).describe("Up to three exact quotes from the passages that support the answer"),
  answered: z.boolean().describe("False if the passages and notes don't answer the question"),
});

export type AskAnswer = z.infer<typeof AskAnswer>;
