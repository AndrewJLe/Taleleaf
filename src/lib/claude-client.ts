import type { Tokens } from "./types";

export type ClaudeErrorCode = "no-key" | "bad-key" | "no-credit" | "not-local" | "busy" | "failed";
/** The answer is null if Claude declined, or was cut short. */
export type ClaudeResponse<T> = { answer: T | null; tokens: Tokens } | { error: ClaudeErrorCode };

export class ClaudeError extends Error {
  constructor(readonly code: ClaudeErrorCode) {
    super(code);
  }
}

/** Calls one of TaleLeaf's own routes that ask Claude. */
export async function request<T>(url: string, body: object, signal?: AbortSignal) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  const result = (await response.json()) as ClaudeResponse<T>;
  if ("error" in result) throw new ClaudeError(result.error);
  return result;
}
