"use client";

import { useEffect, useRef } from "react";

/** Asks before leaving the page you're on for the page a note is about. Without a passage, that's only a chapter. */
export function GoToPassage({
  where,
  chapter,
  passage,
  onGo,
  onStay,
}: {
  where: string;
  /** Its short name. */
  chapter: string;
  passage: boolean;
  onGo: () => void;
  onStay: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const el = dialog.current;
    el?.showModal();
    return () => el?.close();
  }, []);

  return (
    <dialog
      ref={dialog}
      aria-labelledby="go-title"
      onCancel={(e) => {
        e.preventDefault();
        onStay();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onStay();
      }}
      className="m-auto w-[420px] max-w-[calc(100vw-2rem)] rounded-2xl bg-panel p-0 text-ink shadow-2xl backdrop:bg-black/50"
    >
      <div className="p-6">
        <h2 id="go-title" className="text-xl font-semibold">
          {passage ? "Go to this passage?" : `Go to ${chapter}?`}
        </h2>
        <p className="mt-2">{passage && `It’s in “${where}”. `}We’ll keep your place so you can come back.</p>
        <div className="mt-6 flex flex-wrap gap-2">
          <button autoFocus className="btn-main" onClick={onGo}>
            {passage ? "Go to passage" : `Go to ${chapter}`}
          </button>
          <button className="btn-plain" onClick={onStay}>
            Stay here
          </button>
        </div>
      </div>
    </dialog>
  );
}
