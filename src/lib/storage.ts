import { AiError, type AiErrorCode } from "./ai/providers";

/** Whether something couldn't be saved because the browser has no room left. */
export function isFull(error: unknown): boolean {
  // The browser's own error can arrive wrapped in the one for the change it stopped.
  for (let e = error; e instanceof Error || e instanceof DOMException; e = (e as { inner?: unknown }).inner) {
    if (e.name === "QuotaExceededError" || /quota/i.test(e.message)) return true;
  }
  return false;
}

/** What went wrong while asking the AI, or while saving the answer. */
export function problemWith(error: unknown): AiErrorCode | "full" {
  if (error instanceof AiError) return error.code;
  return isFull(error) ? "full" : "failed";
}
