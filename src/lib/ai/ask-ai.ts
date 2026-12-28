import { z } from "zod";
import type { Tokens } from "../types";
import { type Connection, getConnection } from "./connection";
import { AiError, PROVIDERS } from "./providers";

/** One kind of request: what the AI is told to do, and the shape of its answer. */
export interface Task<In, Out extends z.ZodType> {
  answers: Out;
  instructions: string;
  /** Whether to think first. Thinking is billed as output. */
  think: boolean;
  message: (input: In) => string;
}

/**
 * Asks the connected AI. The answer is null if it declined, or was cut short.
 * Throws an AiError if the AI can't be used.
 */
export async function askAi<In, Out extends z.ZodType>(
  task: Task<In, Out>,
  input: In,
  signal: AbortSignal = new AbortController().signal,
  connection: Connection | null = getConnection(),
): Promise<{ answer: z.infer<Out> | null; tokens: Tokens }> {
  if (!connection) throw new AiError("no-key");
  const provider = PROVIDERS[connection.provider];
  const { $schema: _, ...schema } = z.toJSONSchema(task.answers);
  const { instructions, think } = task;
  const reply = await provider.ask(
    connection.key,
    { instructions, message: task.message(input), schema, think },
    signal,
  );
  const answer = task.answers.safeParse(parseJson(reply.text));
  const [inPrice, outPrice] = provider.price;
  const cost = (reply.tokens.input * inPrice + reply.tokens.output * outPrice) / 1_000_000;
  return { answer: answer.success ? answer.data : null, tokens: { ...reply.tokens, cost } };
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

const HELLO: Task<null, z.ZodObject<{ ready: z.ZodBoolean }>> = {
  answers: z.object({ ready: z.boolean() }),
  instructions: "Answer that you are ready.",
  think: false,
  message: () => "Are you ready?",
};

/** Tries a key with one tiny real request, which also shows whether it has credit. */
export async function tryConnection(connection: Connection): Promise<void> {
  const { answer } = await askAi(HELLO, null, undefined, connection);
  if (!answer) throw new AiError("failed", "It answered, but not in a way TaleLeaf understands.");
}
