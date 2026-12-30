"use client";

import { askFirst } from "@/lib/ask-first";
import { type FormEvent, type ReactNode, useId, useRef, useState } from "react";
import { tryConnection } from "@/lib/ai/ask-ai";
import { setConnection, useConnection } from "@/lib/ai/connection";
import { AiError, type AiErrorCode, PROVIDERS, type ProviderId } from "@/lib/ai/providers";

const DIALOG = "ai-settings";

/** Opens the AI settings from anywhere. They're on every page, in the layout. */
export function openAiSettings() {
  (document.getElementById(DIALOG) as HTMLDialogElement | null)?.showModal();
}

const link = (href: string, text: string) => (
  <a className="text-leaf underline" href={href} target="_blank" rel="noreferrer">
    {text}
  </a>
);

const GUIDES: Record<ProviderId, { cost: string; steps: ReactNode[]; note: ReactNode }> = {
  gemini: {
    cost: "Free to start",
    steps: [
      <>Open {link("https://aistudio.google.com/apikey", "Google AI Studio")} and sign in with a Google account.</>,
      <>
        Choose <b>Create API key</b>. If there’s already one in the list, you can use that.
      </>,
      <>Copy the key and paste it below.</>,
    ],
    note: (
      <>
        On the free plan, Google may use what TaleLeaf sends, including the book’s text, to improve its products.
        There’s also a daily limit, and Gemini sometimes won’t quote well-known books, which can leave gaps in your
        guide. See {link("https://ai.google.dev/gemini-api/terms", "Google’s terms")}.
      </>
    ),
  },
  claude: {
    cost: "About 5¢ a novel",
    steps: [
      <>Create an account at {link("https://platform.claude.com", "platform.claude.com")}.</>,
      <>
        Under <b>Billing</b>, add some credit. The least you can add is $5.
      </>,
      <>
        Under <b>API keys</b>, create a key. Copy it and paste it below.
      </>,
    ],
    note: <>Costs are an estimate. Your guide shows what each book has really used.</>,
  },
  openai: {
    cost: "About 5¢ a novel",
    steps: [
      <>
        Sign in at {link("https://platform.openai.com", "platform.openai.com")}. This is separate from ChatGPT, and a
        ChatGPT plan doesn’t cover it.
      </>,
      <>
        Under <b>Billing</b>, add some credit.
      </>,
      <>
        Open {link("https://platform.openai.com/api-keys", "API keys")} and create a key. Copy it and paste it below.
      </>,
    ],
    note: <>Costs are an estimate. Your guide shows what each book has really used.</>,
  },
};

const ORDER: ProviderId[] = ["gemini", "claude", "openai"];

/** Connects the reader's own AI account, with steps for getting a key. */
export function AiSettings() {
  const connection = useConnection();
  const dialog = useRef<HTMLDialogElement>(null);
  const [picked, setPicked] = useState<ProviderId>("gemini");
  const [key, setKey] = useState("");
  const [trying, setTrying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const field = useId();
  const { name, company, looksLike } = PROVIDERS[picked];
  const guide = GUIDES[picked];

  function pick(id: ProviderId) {
    setPicked(id);
    setKey("");
    setError(null);
  }

  async function connect(event: FormEvent) {
    event.preventDefault();
    // Copying a key often brings a space or line break along.
    const clean = key.replace(/\s/g, "");
    if (!clean || trying) return;
    const other = ORDER.find((id) => id !== picked && PROVIDERS[id].looksLike.test(clean));
    if (other && !looksLike.test(clean)) {
      return setError(
        `That looks like a ${PROVIDERS[other].name} key. Choose ${PROVIDERS[other].name} above to use it.`,
      );
    }
    setTrying(true);
    setError(null);
    try {
      await tryConnection({ provider: picked, key: clean });
      setConnection({ provider: picked, key: clean });
      setKey("");
    } catch (e) {
      setError(explain(e, name));
    } finally {
      setTrying(false);
    }
  }

  return (
    <dialog
      ref={dialog}
      id={DIALOG}
      aria-labelledby="ai-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) e.currentTarget.close();
      }}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[560px] max-w-[calc(100vw-2rem)] overflow-y-auto rounded-2xl bg-panel p-0 text-ink shadow-2xl backdrop:bg-black/50"
    >
      <div className="p-6">
        <div className="flex items-start justify-between gap-3">
          <h2 id="ai-title" className="text-xl font-semibold">
            AI settings
          </h2>
          <button
            className="-mt-1.5 -mr-3 min-h-11 rounded-lg px-3 font-semibold text-leaf hover:underline"
            onClick={() => dialog.current?.close()}
          >
            {connection ? "Done" : "Not now"}
          </button>
        </div>
        <p className="mt-1 text-muted">
          The story guide, Ask and note suggestions need an AI. Reading, highlights and notes work without one.
        </p>

        <div role="status">
          {connection && (
            <div className="mt-5 flex flex-wrap items-center justify-between gap-x-4 rounded-lg bg-notice px-4 py-2.5">
              <p>
                <b>{connection.name} is connected.</b> Key ending in {connection.key.slice(-4)}
              </p>
              <button
                className="min-h-11 font-semibold hover:underline"
                onClick={async () => {
                  const ok = await askFirst({
                    title: `Remove your ${connection.name} key?`,
                    body: "TaleLeaf keeps no other copy, so you’ll need the key again to use the guide and Ask. Your guides and answers stay.",
                    yes: "Remove key",
                  });
                  if (ok) setConnection(null);
                }}
              >
                Remove key
              </button>
            </div>
          )}
        </div>

        <fieldset className="mt-5">
          <legend className="mb-2 font-semibold">{connection ? "Use a different AI or key" : "Choose an AI"}</legend>
          <div className="grid gap-2 sm:grid-cols-3">
            {ORDER.map((id) => (
              <label
                key={id}
                className="flex cursor-pointer items-baseline justify-between gap-2 rounded-lg border-2 border-edge px-3.5 py-2.5 has-checked:border-leaf has-checked:ring-1 has-checked:ring-leaf has-focus-visible:outline-3 has-focus-visible:outline-offset-4 has-focus-visible:outline-[#e0a100] sm:flex-col sm:gap-0"
              >
                <input type="radio" name="ai" className="sr-only" checked={picked === id} onChange={() => pick(id)} />
                <span className="font-semibold">{PROVIDERS[id].name}</span>
                <span className="text-sm text-muted">{GUIDES[id].cost}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <h3 className="mt-5 font-semibold">Get a {name} key</h3>
        <ol className="mt-1.5 list-decimal space-y-1.5 pl-5">
          {guide.steps.map((step, i) => (
            <li key={i}>{step}</li>
          ))}
        </ol>
        <p className="mt-3 text-sm text-muted">{guide.note}</p>

        <form className="mt-5" onSubmit={connect}>
          <label htmlFor={field} className="mb-1.5 block font-semibold">
            {name} API key
          </label>
          <div className="flex flex-wrap gap-2">
            <input
              id={field}
              type="password"
              autoComplete="off"
              spellCheck={false}
              value={key}
              onChange={(e) => setKey(e.target.value)}
              className="min-h-11 min-w-0 flex-1 basis-60 rounded-lg border border-edge bg-page px-3"
            />
            <button className="btn-main" disabled={!key.trim() || trying}>
              {trying ? "Checking…" : "Connect"}
            </button>
          </div>
          <div role="alert">{error && <p className="mt-3 rounded-lg bg-notice px-4 py-3">{error}</p>}</div>
        </form>

        <p className="mt-5 border-t border-line pt-4 text-sm text-muted">
          Your key stays in this browser and is only ever sent to {company}. TaleLeaf never sees it. Anyone who uses
          this browser could use it too, so remove it on a shared computer.
        </p>
      </div>
    </dialog>
  );
}

function explain(error: unknown, name: string): string {
  if (!(error instanceof AiError)) return "Something went wrong. Please try again.";
  const reasons: Partial<Record<AiErrorCode, string>> = {
    "bad-key": `${name} didn’t accept that key. Check that you copied all of it.`,
    "no-credit": `The key works, but the account has no credit. Add some, then connect again.`,
    limit: `The key works, but it has reached today’s limit. Try again tomorrow.`,
    region: `${name} isn’t available where you are.`,
    busy: `${name} is busy or can’t be reached. Try again in a minute.`,
  };
  const reason = reasons[error.code] ?? `${name} couldn’t answer.`;
  return error.code === "failed" && error.detail ? `${reason} It said: ${error.detail}` : reason;
}
