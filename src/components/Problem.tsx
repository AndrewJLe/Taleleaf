import type { ReactNode } from "react";
import { useConnection } from "@/lib/ai/connection";
import type { AiErrorCode } from "@/lib/ai/providers";
import { openAiSettings } from "./AiSettings";

/** Says why the AI can't answer, and how to fix it. */
export function Problem({ code, onRetry }: { code: AiErrorCode | "full"; onRetry: () => void }) {
  const name = useConnection()?.name ?? "The AI";
  const problems: Record<AiErrorCode | "full", ReactNode> = {
    "no-key": "Connect an AI first, then try again.",
    "bad-key": `${name} didn’t accept your key. It may have been deleted or changed.`,
    "no-credit": `Your ${name} account is out of credit. Add some, then try again.`,
    limit: `You’ve reached ${name}’s limit for today. Everything so far is saved, and it carries on once the limit resets.`,
    region: `${name} isn’t available where you are. You can connect a different AI.`,
    busy: `${name} is busy, or can’t be reached. Everything so far is saved.`,
    full: "Your browser is out of storage space, so the answer couldn’t be saved. Free up some disk space, then try again.",
    failed: "Something went wrong. Everything so far is saved.",
  };
  const inSettings = ["no-key", "bad-key", "no-credit", "limit", "region"].includes(code);

  return (
    <div className="mb-5 rounded-lg bg-notice px-4 py-3">
      <p>{problems[code]}</p>
      <div className="mt-1 flex flex-wrap gap-x-5">
        <button className="min-h-11 font-semibold hover:underline" onClick={onRetry}>
          Try again
        </button>
        {inSettings && (
          <button className="min-h-11 font-semibold hover:underline" onClick={openAiSettings}>
            AI settings
          </button>
        )}
      </div>
    </div>
  );
}
