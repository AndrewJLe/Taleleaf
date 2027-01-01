"use client";

import { type ReactNode, useEffect, useRef } from "react";
import { showBackup } from "@/lib/show-backup";

/** How to put TaleLeaf on an iPhone's Home Screen, and bring the library along. */
export function HomeScreenHelp({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = dialog.current;
    el?.showModal();
    return () => el?.close();
  }, []);

  return (
    <dialog
      ref={dialog}
      aria-labelledby="home-screen-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[460px] max-w-[calc(100vw-2rem)] overflow-y-auto rounded-2xl bg-panel p-0 text-ink shadow-2xl backdrop:bg-black/50"
    >
      <div className="p-6">
        <div className="flex items-center gap-4">
          <img src="/icons/spring-192.png" alt="" width={60} height={60} className="rounded-[14px]" />
          <h2 id="home-screen-title" className="text-xl leading-tight font-semibold">
            Add TaleLeaf to your Home Screen
          </h2>
        </div>
        <p className="mt-4">
          It opens like an app, without Safari’s bars. It also keeps its own library, so bring your books along with a
          backup.
        </p>
        <ol className="mt-5 space-y-4">
          <Step n={1} title="Save a backup">
            <p>Save the file to your iPhone or iPad.</p>
            <button className="btn-plain mt-2" onClick={() => showBackup()}>
              Make a backup
            </button>
          </Step>
          <Step n={2} title="Add the icon">
            <p>In Safari, open Share and choose Add to Home Screen. Share may be behind the three dots.</p>
          </Step>
          <Step n={3} title="Restore your backup">
            <p>Open TaleLeaf from the new icon, press Restore a backup, and choose the file.</p>
          </Step>
        </ol>
        <p className="mt-5 rounded-lg bg-notice px-4 py-3">
          From then on, read from the icon. Books you add there won’t show up in Safari. You’ll need to connect your AI,
          sign in and choose your reading settings there again.
        </p>
        <button className="btn-main mt-5" onClick={onClose}>
          Done
        </button>
      </div>
    </dialog>
  );
}

const Step = ({ n, title, children }: { n: number; title: string; children: ReactNode }) => (
  <li className="flex gap-3">
    <span
      aria-hidden
      className="grid size-7 shrink-0 place-items-center rounded-full bg-note font-semibold text-leaf-strong"
    >
      {n}
    </span>
    <div className="min-w-0">
      <h3 className="font-semibold">{title}</h3>
      {children}
    </div>
  </li>
);
