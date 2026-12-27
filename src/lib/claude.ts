import Anthropic, {
  APIConnectionError,
  APIError,
  AuthenticationError,
  InternalServerError,
  PaymentRequiredError,
  PermissionDeniedError,
  RateLimitError,
} from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { z } from "zod";
import type { ClaudeErrorCode, ClaudeResponse } from "./claude-client";

/** Answers a request from TaleLeaf's own pages by asking Claude. Runs on the server, where the key is. */
export async function askClaude<In extends z.ZodType, Out extends z.ZodType>(
  request: Request,
  task: {
    accepts: In;
    answers: Out;
    instructions: string;
    /** Whether Claude may think first. Thinking is billed as output. */
    think: boolean;
    message: (input: z.infer<In>) => string;
  },
): Promise<Response> {
  const reply = (body: ClaudeResponse<z.infer<Out>>, status = 200) => Response.json(body, { status });
  if (!isLocal(request)) return reply({ error: "not-local" }, 403);
  const apiKey = process.env.ANTHROPIC_API_KEY?.trim();
  if (!apiKey) return reply({ error: "no-key" }, 503);

  const input = task.accepts.safeParse(await request.json().catch(() => null));
  if (!input.success) return reply({ error: "failed" }, 400);

  try {
    const message = await new Anthropic({ apiKey, timeout: 120_000 }).messages.create(
      {
        model: "claude-haiku-5-5",
        max_tokens: 8000,
        thinking: { type: task.think ? "adaptive" : "disabled" },
        output_config: { effort: task.think ? "low" : "medium", format: zodOutputFormat(task.answers) },
        system: task.instructions,
        messages: [{ role: "user", content: task.message(input.data) }],
      },
      { signal: request.signal },
    );
    const text = message.content.map((block) => (block.type === "text" ? block.text : "")).join("");
    const answer = task.answers.safeParse(parseJson(text));
    return reply({
      // Claude may decline, or be cut short. It has still been paid for.
      answer: answer.success ? answer.data : null,
      tokens: { input: message.usage.input_tokens, output: message.usage.output_tokens },
    });
  } catch (error) {
    if (request.signal.aborted) return reply({ error: "failed" }, 499);
    const code = codeFor(error);
    console.error(`Claude: ${code}`, error instanceof Error ? error.message : error);
    return reply({ error: code }, 502);
  }
}

/** Until there are accounts, only this computer may use the key, and only from TaleLeaf's own pages. */
function isLocal(request: Request): boolean {
  const host = request.headers.get("host") ?? "";
  const origin = request.headers.get("origin");
  if (!/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host)) return false;
  return origin !== null && URL.canParse(origin) && new URL(origin).host === host;
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function codeFor(error: unknown): ClaudeErrorCode {
  if (error instanceof PaymentRequiredError) return "no-credit";
  if (error instanceof APIError && /credit balance/i.test(error.message)) return "no-credit";
  if (error instanceof AuthenticationError || error instanceof PermissionDeniedError) return "bad-key";
  if (error instanceof RateLimitError || error instanceof InternalServerError || error instanceof APIConnectionError)
    return "busy";
  return "failed";
}
