import type { Tokens } from "../types";

/**
 * The AI services a reader can connect. Requests go straight from the browser to
 * the service with the reader's own key, so TaleLeaf has no server that sees keys
 * or book text.
 */

export type ProviderId = "gemini" | "claude" | "openai";

export type AiErrorCode =
  | "no-key"
  | "bad-key"
  | "no-credit"
  /** Used up for the day, so trying again soon won't help. */
  | "limit"
  | "region"
  /** Overloaded, asked too quickly, or out of reach. Worth another try. */
  | "busy"
  | "failed";

export class AiError extends Error {
  constructor(
    readonly code: AiErrorCode,
    /** What the service said, if anything. */
    readonly detail = "",
  ) {
    super(detail ? `${code}: ${detail}` : code);
  }
}

export interface Question {
  instructions: string;
  message: string;
  /** The JSON Schema the answer has to follow. */
  schema: object;
  /** Whether to think first. Thinking is billed as output. */
  think: boolean;
}

export interface Provider {
  id: ProviderId;
  name: string;
  company: string;
  /** Recognises this service's keys, to catch one pasted in the wrong place. */
  looksLike: RegExp;
  /** US dollars for a million tokens in, and out. */
  price: [number, number];
  ask(key: string, question: Question, signal: AbortSignal): Promise<{ text: string; tokens: Tokens }>;
}

const MAX_OUTPUT = 8000;

const claude: Provider = {
  id: "claude",
  name: "Claude",
  company: "Anthropic",
  looksLike: /^sk-ant-/,
  price: [0.1, 0.5],
  async ask(key, { instructions, message, schema, think }, signal) {
    const reply = await post(
      "https://api.anthropic.com/v1/messages",
      {
        "x-api-key": key,
        "anthropic-version": "2023-06-01",
        // Meant for apps that would expose their own key. Here it's the reader's, in their own browser.
        "anthropic-dangerous-direct-browser-access": "true",
      },
      {
        model: "claude-haiku-5-5",
        max_tokens: MAX_OUTPUT,
        thinking: { type: think ? "adaptive" : "disabled" },
        output_config: { effort: think ? "low" : "medium", format: { type: "json_schema", schema } },
        system: instructions,
        messages: [{ role: "user", content: message }],
      },
      signal,
      (status, said) => {
        if (status === 402 || /credit balance/i.test(said)) return "no-credit";
        if (status === 401 || status === 403) return "bad-key";
        return undefined;
      },
    );
    return {
      text: join(reply.content, (block) => (block.type === "text" ? block.text : "")),
      tokens: { input: reply.usage?.input_tokens ?? 0, output: reply.usage?.output_tokens ?? 0 },
    };
  },
};

const openai: Provider = {
  id: "openai",
  name: "GPT",
  company: "OpenAI",
  looksLike: /^sk-(?!ant-)/,
  price: [0.1, 0.5],
  async ask(key, { instructions, message, schema, think }, signal) {
    const reply = await post(
      "https://api.openai.com/v1/responses",
      { authorization: `Bearer ${key}` },
      {
        model: "gpt-6-luna",
        instructions,
        input: message,
        max_output_tokens: MAX_OUTPUT,
        reasoning: { effort: think ? "low" : "none" },
        text: { format: { type: "json_schema", name: "answer", strict: true, schema } },
        // Ask OpenAI not to keep the conversation.
        store: false,
      },
      signal,
      (status, said) => {
        if (/insufficient_quota|credit_balance_exhausted/.test(said)) return "no-credit";
        if (status === 403 && /country|region|territory/i.test(said)) return "region";
        if (status === 401 || status === 403) return "bad-key";
        return undefined;
      },
    );
    return {
      text: join(reply.output, (item) =>
        item.type === "message" ? join(item.content, (part) => (part.type === "output_text" ? part.text : "")) : "",
      ),
      tokens: { input: reply.usage?.input_tokens ?? 0, output: reply.usage?.output_tokens ?? 0 },
    };
  },
};

const gemini: Provider = {
  id: "gemini",
  name: "Gemini",
  company: "Google",
  looksLike: /^(AIza|AQ\.)/,
  price: [0.3, 2.5],
  async ask(key, { instructions, message, schema, think }, signal) {
    const reply = await post(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent",
      { "x-goog-api-key": key },
      {
        systemInstruction: { parts: [{ text: instructions }] },
        contents: [{ role: "user", parts: [{ text: message }] }],
        generationConfig: {
          responseMimeType: "application/json",
          responseJsonSchema: schema,
          maxOutputTokens: MAX_OUTPUT,
          thinkingConfig: { thinkingLevel: think ? "low" : "minimal" },
        },
      },
      signal,
      (status, said) => {
        if (/API_KEY_INVALID|API key not valid/i.test(said)) return "bad-key";
        if (/location is not supported/i.test(said)) return "region";
        if (/per.?day/i.test(said)) return "limit";
        if (status === 402) return "no-credit";
        if (status === 401 || status === 403) return "bad-key";
        return undefined;
      },
    );
    // Gemini sends no text if it stops itself, for one because it recognises a book it's quoting.
    const parts = reply.candidates?.[0]?.content?.parts;
    const usage = reply.usageMetadata;
    return {
      text: join(parts, (part) => (part.thought ? "" : (part.text ?? ""))),
      tokens: {
        input: usage?.promptTokenCount ?? 0,
        output: (usage?.candidatesTokenCount ?? 0) + (usage?.thoughtsTokenCount ?? 0),
      },
    };
  },
};

export const PROVIDERS: Record<ProviderId, Provider> = { gemini, claude, openai };

/** A reply whose shape is the service's own. Everything read from it is checked before use. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Reply = any;

function join(list: unknown, read: (item: Reply) => unknown): string {
  return Array.isArray(list) ? list.map((item) => String(read(item) ?? "")).join("") : "";
}

async function post(
  url: string,
  headers: Record<string, string>,
  body: object,
  signal: AbortSignal,
  explain: (status: number, said: string) => AiErrorCode | undefined,
): Promise<Reply> {
  let response: Response;
  let said: string;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify(body),
      signal: AbortSignal.any([signal, AbortSignal.timeout(120_000)]),
      // Don't tell the service which page asked.
      referrerPolicy: "no-referrer",
    });
    said = await response.text();
  } catch (error) {
    if (signal.aborted) throw error;
    throw new AiError("busy", "The service couldn’t be reached.");
  }
  let reply: Reply = null;
  try {
    reply = JSON.parse(said);
  } catch {
    // An error page rather than an answer.
  }
  if (response.ok && reply) return reply;
  const { status } = response;
  const code = explain(status, said) ?? (status === 408 || status === 429 || status >= 500 ? "busy" : "failed");
  throw new AiError(code, String(reply?.error?.message ?? `Error ${status}`).slice(0, 300));
}
