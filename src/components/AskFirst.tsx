"use client";

import { useEffect, useRef } from "react";
import { type Asking, useAsking } from "@/lib/ask-first";

/** Once on every page: whatever is being asked before something is thrown away. */
export function AskFirstHost() {
  const asking = useAsking();
  return asking && <Question key={asking.what.title} {...asking.what} onAnswer={asking.answer} />;
}

function Question({ title, body, yes, no = "Keep it", onAnswer }: Asking & { onAnswer: (yes: boolean) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = dialog.current;
    el?.showModal();
    return () => el?.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      role="alertdialog"
      aria-labelledby="ask-first-title"
      aria-describedby="ask-first-body"
      onCancel={(e) => {
        e.preventDefault();
        onAnswer(false);
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onAnswer(false);
      }}
      className="m-auto w-[430px] max-w-[calc(100vw-2rem)] rounded-2xl bg-panel p-0 text-ink shadow-2xl backdrop:bg-black/50"
    >
      <div className="p-6">
        <h2 id="ask-first-title" className="text-xl font-semibold wrap-break-word">
          {title}
        </h2>
        <p id="ask-first-body" className="mt-2 wrap-break-word whitespace-pre-line">
          {body}
        </p>
        <div className="mt-6 flex flex-wrap gap-2">
          <button className="btn-main bg-danger hover:bg-danger/85" onClick={() => onAnswer(true)}>
            {yes}
          </button>
          <button autoFocus className="btn-plain" onClick={() => onAnswer(false)}>
            {no}
          </button>
        </div>
      </div>
    </dialog>
  );
}
