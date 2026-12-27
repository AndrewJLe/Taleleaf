import type { ReactNode } from "react";
import type { ClaudeErrorCode } from "@/lib/claude-client";

const PROBLEMS: Record<ClaudeErrorCode | "full", ReactNode> = {
  "no-key": (
    <>
      <p className="font-semibold">TaleLeaf needs a Claude API key</p>
      <ol className="mt-2 list-decimal space-y-1 pl-5">
        <li>
          Create a key at{" "}
          <a className="text-leaf underline" href="https://platform.claude.com" target="_blank" rel="noreferrer">
            platform.claude.com
          </a>
          .
        </li>
        <li>
          In the project folder, copy <code>.env.example</code> to <code>.env.local</code> and paste the key into it.
        </li>
        <li>Save the file, wait a moment, then try again.</li>
      </ol>
    </>
  ),
  "bad-key": <p>Claude didn’t accept your API key. Check the one in .env.local, then try again.</p>,
  "no-credit": <p>Your Claude account is out of credit. Add some at platform.claude.com, then try again.</p>,
  "not-local": <p>For now, this only works at localhost on the computer that runs TaleLeaf.</p>,
  busy: <p>Claude is busy or can’t be reached. Everything so far is saved.</p>,
  full: (
    <p>
      Your browser is out of storage space, so the answer couldn’t be saved. Free up some disk space, then try again.
    </p>
  ),
  failed: <p>Something went wrong. Everything so far is saved.</p>,
};

/** Says why Claude can’t answer, and how to fix it. */
export function Problem({ code, onRetry }: { code: ClaudeErrorCode | "full"; onRetry: () => void }) {
  return (
    <div className="mb-5 rounded-lg bg-notice px-4 py-3">
      {PROBLEMS[code]}
      <button className="mt-1 min-h-11 font-semibold text-leaf hover:underline" onClick={onRetry}>
        Try again
      </button>
    </div>
  );
}
