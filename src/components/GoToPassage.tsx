"use client";

import { useEffect, useRef } from "react";

/** Asks before leaving the page you're on for the page a note is about. */
export function GoToPassage({ where, onGo, onStay }: { where: string; onGo: () => void; onStay: () => void }) {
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
          Go to this passage?
        </h2>
        <p className="mt-2">It’s in “{where}”. We’ll keep your place so you can come back.</p>
        <div className="mt-6 flex flex-wrap gap-2">
          <button autoFocus className="btn-main" onClick={onGo}>
            Go to passage
          </button>
          <button className="btn-plain" onClick={onStay}>
            Stay here
          </button>
        </div>
      </div>
    </dialog>
  );
}
