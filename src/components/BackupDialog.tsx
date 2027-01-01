"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { type ReactNode, useEffect, useRef, useState } from "react";
import {
  type Backup,
  BackupError,
  EXTENSION,
  makeBackup,
  openBackup,
  type Plan,
  planRestore,
  type Progress,
  type Restored,
  restoreBackup,
  type Saved,
} from "@/lib/backup";
import { titleOf } from "@/lib/books";
import { db } from "@/lib/db";
import { onShowBackup } from "@/lib/show-backup";
import { isFull } from "@/lib/storage";

type Step =
  | { at: "start" }
  | { at: "saving" | "opening" | "restoring"; progress?: Progress }
  | { at: "saved"; saved: Saved; file: File; canShare: boolean }
  | { at: "asking"; backup: Backup; plan: Plan }
  | { at: "restored"; restored: Restored };

const START: Step = { at: "start" };
/** Long enough for a phone to ask whether to download it, and for a big one to be written. */
const KEPT_FOR = 10 * 60_000;

const some = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;
const day = (at: number) => new Date(at).toLocaleDateString(undefined, { dateStyle: "long" });

function sizeOf(bytes: number): string {
  const mb = bytes / 1_000_000;
  return mb < 1 ? "less than 1 MB" : `${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB`;
}

/** Named by the day where the reader is. */
function nameFor(now: Date): string {
  const two = (n: number) => String(n).padStart(2, "0");
  return `TaleLeaf backup ${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}.${EXTENSION}`;
}

/** Saving the library in one file, and restoring it. It's on every page, in the layout. */
export function BackupDialog() {
  const dialog = useRef<HTMLDialogElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState<Step>(START);
  const [error, setError] = useState<string | null>(null);
  const [goFurther, setGoFurther] = useState(true);
  const books = useLiveQuery(() => db.books.count());
  const busy = step.at === "saving" || step.at === "opening" || step.at === "restoring";
  const working = useRef(false);

  /** One thing at a time. If it fails, says why and goes back to the start. */
  async function run(work: () => Promise<Step>, sorry: (e: unknown) => string) {
    if (working.current) return;
    working.current = true;
    setError(null);
    try {
      setStep(await work());
    } catch (e) {
      if (!(e instanceof BackupError)) console.error(e);
      setError(e instanceof BackupError ? e.message : sorry(e));
      setStep(START);
    } finally {
      working.current = false;
    }
  }

  const make = () =>
    run(
      async () => {
        setStep({ at: "saving" });
        const saved = await makeBackup(db, (progress) => setStep({ at: "saving", progress }));
        const file = new File([saved.file], nameFor(new Date()), { type: saved.file.type });
        return { at: "saved", saved, file, canShare: navigator.canShare?.({ files: [file] }) ?? false };
      },
      () => "The backup couldn’t be made. Your library hasn’t changed. Please try again.",
    );

  const open = (file: File) =>
    run(
      async () => {
        setStep({ at: "opening" });
        const backup = await openBackup(file);
        setGoFurther(true);
        return { at: "asking", backup, plan: await planRestore(db, backup) };
      },
      () => "That file couldn’t be opened. Please try again.",
    );

  const restore = (backup: Backup) =>
    run(
      async () => {
        setStep({ at: "restoring" });
        const restored = await restoreBackup(db, backup, { goFurther }, (progress) =>
          setStep({ at: "restoring", progress }),
        );
        // Ask the browser not to clear the library when it runs low on space.
        void navigator.storage?.persist?.();
        return { at: "restored", restored };
      },
      (e) =>
        `${isFull(e) ? "There isn’t enough storage space in this browser for all of it." : "Not everything could be restored."} What was already here is safe, and so is anything that was added. Restore the same file again to carry on.`,
    );

  const latest = useRef(open);
  useEffect(() => {
    latest.current = open;
  });
  useEffect(
    () =>
      onShowBackup((file) => {
        if (dialog.current && !dialog.current.open) dialog.current.showModal();
        if (file) void latest.current(file);
      }),
    [],
  );

  function save(file: File) {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(file);
    link.download = file.name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), KEPT_FOR);
  }

  async function share(file: File) {
    try {
      await navigator.share({ files: [file] });
    } catch (e) {
      // Closing the menu without choosing anything isn't a problem.
      if (e instanceof DOMException && e.name === "AbortError") return;
      console.error(e);
      setError("Sharing didn’t work. Use Save file instead.");
    }
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby="backup-title"
      onClose={() => {
        if (working.current) return;
        setStep(START);
        setError(null);
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) e.currentTarget.close();
      }}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[480px] max-w-[calc(100vw-2rem)] overflow-y-auto rounded-2xl bg-panel p-0 text-ink shadow-2xl backdrop:bg-black/50"
    >
      <div className="p-6">
        <div className="flex items-start justify-between gap-3">
          <h2 id="backup-title" className="text-xl font-semibold">
            Backup
          </h2>
          <button
            className="-mt-1.5 -mr-3 min-h-11 rounded-lg px-3 font-semibold text-leaf hover:underline"
            onClick={() => dialog.current?.close()}
          >
            {busy ? "Hide" : "Done"}
          </button>
        </div>
        {/* Without `accept`, as an iPhone won't let a file be chosen if it doesn't know the ending. */}
        <input
          ref={picker}
          type="file"
          aria-label="Choose a backup"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void open(file);
          }}
        />

        <div role="alert">{error && <p className="mt-4 rounded-lg bg-notice px-4 py-3">{error}</p>}</div>

        <div role="status">
          {busy && <Working step={step} />}
          {step.at === "saved" && (
            <>
              <p className="mt-1">
                <b>Your backup is ready.</b> It has {some(step.saved.books, "book")} and{" "}
                {some(step.saved.notes, "note or highlight", "notes and highlights")}, and takes up{" "}
                {sizeOf(step.file.size)}.
              </p>
              {step.saved.withoutFile > 0 && (
                <p className="mt-3 rounded-lg bg-notice px-4 py-2.5">
                  {step.saved.withoutFile === 1
                    ? "1 book’s file isn’t on this device, so only its notes, guide and place are in the backup."
                    : `${step.saved.withoutFile} books’ files aren’t on this device, so only their notes, guides and places are in the backup.`}
                </p>
              )}
            </>
          )}
          {step.at === "restored" && <Finished {...step.restored} />}
        </div>

        {step.at === "start" && (
          <>
            <Part title="Save your library">
              <p>
                One file with your books, covers, notes, highlights, guesses, story guides, questions, bookmarks, looked-up
                words and folders, and your place in each book.
              </p>
              <p className="mt-2 text-sm text-muted">
                It never has your AI key or sign-in in it. Reading settings and notes you haven’t saved yet are left out
                too. Anyone who has the file can read it, so keep it somewhere private.
              </p>
              <button className="btn-main mt-4" disabled={!books} onClick={() => void make()}>
                Make a backup
              </button>
              {books === 0 && <p className="mt-2 text-sm text-muted">There are no books here to back up yet.</p>}
            </Part>
            <Part title="Restore a backup">
              <p>Adds what’s in the file to what’s already here. Nothing you’ve written here is removed or replaced.</p>
              <button className="btn-plain mt-4" onClick={() => picker.current?.click()}>
                Choose a backup
              </button>
            </Part>
          </>
        )}

        {step.at === "saved" && (
          <>
            <div className="mt-5 flex flex-wrap gap-2">
              <button className="btn-main" onClick={() => save(step.file)}>
                Save file
              </button>
              {step.canShare && (
                <button className="btn-plain" onClick={() => void share(step.file)}>
                  Share
                </button>
              )}
            </div>
            <p className="mt-3 text-sm text-muted">
              It goes to your downloads. On an iPhone or iPad, that’s in the Files app. Keep a copy somewhere other than
              this device.
            </p>
          </>
        )}

        {step.at === "asking" && (
          <Asking
            {...step}
            goFurther={goFurther}
            onGoFurther={setGoFurther}
            onYes={() => void restore(step.backup)}
            onNo={() => setStep(START)}
          />
        )}
      </div>
    </dialog>
  );
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-5 border-line not-first-of-type:border-t not-first-of-type:pt-5">
      <h3 className="mb-1 font-semibold">{title}</h3>
      {children}
    </section>
  );
}

function Working({ step }: { step: Step }) {
  const progress = "progress" in step ? step.progress : undefined;
  const what =
    step.at === "saving" ? "Making your backup…" : step.at === "opening" ? "Opening the backup…" : "Restoring…";
  return (
    <div className="mt-4">
      <p>{what}</p>
      {progress && progress.total > 0 && (
        <progress
          aria-label={what}
          className="mt-3 h-1.5 w-full accent-leaf"
          max={progress.total}
          value={progress.done}
        />
      )}
      {step.at === "restoring" && <p className="mt-2 text-sm text-muted">Keep TaleLeaf open until it’s finished.</p>}
    </div>
  );
}

function Asking(props: {
  backup: Backup;
  plan: Plan;
  goFurther: boolean;
  onGoFurther: (on: boolean) => void;
  onYes: () => void;
  onNo: () => void;
}) {
  const { newBooks, knownBooks, newFiles, newNotes, bothNotes, further } = props.plan;
  const lines = [
    newBooks > 0 && `Adds ${some(newBooks, "book")}`,
    newFiles > 0 && `Adds the files of ${some(newFiles, "book")} you already have here`,
    newNotes > 0 && `Adds ${some(newNotes, "note or highlight", "notes and highlights")}`,
    bothNotes > 0 && `${some(bothNotes, "note says", "notes say")} something different here, so you’ll have both versions`,
  ].filter((line) => line !== false);
  return (
    <>
      <p className="mt-1">
        <b>Backup from {day(props.backup.savedAt)}.</b>{" "}
        {knownBooks > 0 && newBooks === 0
          ? "You already have every book in it."
          : knownBooks > 0 && `You already have ${some(knownBooks, "book")} that ${knownBooks === 1 ? "is" : "are"} in it.`}
      </p>
      {lines.length > 0 && (
        <ul className="mt-3 list-disc space-y-1 pl-5">
          {lines.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      )}
      {further.length > 0 && (
        <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-lg bg-notice px-4 py-3">
          <input
            type="checkbox"
            className="mt-1 size-5 shrink-0 accent-leaf"
            checked={props.goFurther}
            onChange={(e) => props.onGoFurther(e.target.checked)}
          />
          <span className="min-w-0 wrap-break-word">
            Move on to the backup’s place in {further.length === 1 ? titleOf(further[0]!) : some(further.length, "book")}
            <span className="block text-sm text-muted">
              You’d read further there than you have here
              {further.length > 1 && `: ${further.slice(0, 5).map(titleOf).join(", ")}${further.length > 5 ? "…" : ""}`}.
            </span>
          </span>
        </label>
      )}
      <p className="mt-4 text-sm text-muted">
        Nothing you’ve written here is removed or replaced. Anything in the backup that you’ve deleted since comes back.
        If a book has a story guide in both, the one that has got further is kept.
      </p>
      <div className="mt-5 flex flex-wrap gap-2">
        <button className="btn-main" onClick={props.onYes}>
          Restore
        </button>
        <button className="btn-plain" onClick={props.onNo}>
          Cancel
        </button>
      </div>
    </>
  );
}

function Finished({ books, notes, damaged }: Restored) {
  const added = [
    ...(books > 0 ? [some(books, "book")] : []),
    ...(notes > 0 ? [some(notes, "note or highlight", "notes and highlights")] : []),
  ].join(" and ");
  return (
    <>
      <p className="mt-1">
        <b>Your library is restored.</b> {added ? `Added ${added}.` : "All its books and notes were here already."}
      </p>
      {damaged > 0 && (
        <p className="mt-3 rounded-lg bg-notice px-4 py-2.5">
          {some(damaged, "thing")} in the backup {damaged === 1 ? "was" : "were"} damaged and couldn’t be added.
        </p>
      )}
    </>
  );
}
