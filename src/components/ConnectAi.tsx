import type { ReactNode } from "react";
import { openAiSettings } from "./AiSettings";

/** Stands in for something that needs an AI until one is connected. */
export function ConnectAi({ children }: { children: ReactNode }) {
  return (
    <div>
      {children}
      <p className="mt-3 text-muted">
        This needs an AI account of your own. Gemini is free to start with, and it takes a couple of minutes to set up.
      </p>
      <button className="btn-main mt-4" onClick={openAiSettings}>
        Connect an AI
      </button>
    </div>
  );
}
