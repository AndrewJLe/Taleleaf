"use client";

import { type ReactNode, useId, useRef, useState } from "react";
import { useAccount } from "@/lib/account";
import { askFirst } from "@/lib/ask-first";
import { stateOf, titleOf } from "@/lib/books";
import { db, removeBook, removeFile } from "@/lib/db";
import { addFolder, BOOKS, fileBook } from "@/lib/folders";
import type { Book, Folder } from "@/lib/types";
import { DotsIcon, PlusIcon, TickIcon } from "../icons";
import { NameForm } from "../NameForm";
import { CoverEditor } from "./CoverEditor";

interface Props {
  book: Book;
  hasFile: boolean;
  folders: Folder[];
  /** Moves it one place back or forward, where books are in the reader's own order. */
  onShift?: (by: -1 | 1) => void;
}

/** Everything that can be done with a book besides reading it. */
export function BookMenu({ book, hasFile, folders, onShift }: Props) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<"all" | "naming" | "removing">("all");
  const [dressing, setDressing] = useState(false);
  const synced = useAccount().status === "in";
  const close = () => menu.current?.hidePopover();
  const finished = stateOf(book) === "finished";

  /** Everything about a book goes with it, so it says what there is before asking. */
  async function removeAll() {
    close();
    const count = (table: "notes" | "asked" | "bookmarks" | "labels" | "guide") =>
      db[table].where("bookId").equals(book.id).count();
    const [notes, answers, bookmarks, tags, guide] = await Promise.all([
      count("notes"),
      count("asked"),
      count("bookmarks"),
      count("labels"),
      count("guide"),
    ]);
    const some = (n: number, one: string, many = `${one}s`) => (n > 0 ? [n === 1 ? `1 ${one}` : `${n} ${many}`] : []);
    const lost = [
      ...some(notes, "note or highlight", "notes and highlights"),
      ...some(tags, "tag"),
      ...some(bookmarks, "bookmark"),
      ...some(answers, "answer from Ask", "answers from Ask"),
      ...(guide > 0 ? ["its guide"] : []),
      "your place in it",
    ];
    const list = lost.length > 1 ? `${lost.slice(0, -1).join(", ")} and ${lost.at(-1)}` : lost[0];
    const ok = await askFirst({
      title: `Delete “${titleOf(book)}”?`,
      body: `This also deletes ${list}${synced ? ", on all your devices" : ""}. It can’t be undone.`,
      yes: "Delete book",
    });
    if (ok) await removeBook(book.id);
  }

  return (
    <span data-still className="shrink-0">
      <button
        ref={button}
        type="button"
        popoverTarget={id}
        aria-label={`More for ${titleOf(book)}`}
        title="Folders, cover and more"
        className="btn-icon on-hover"
      >
        <DotsIcon />
      </button>
      <div
        ref={menu}
        id={id}
        popover="auto"
        onBeforeToggle={(e) => {
          if (e.newState !== "open") return;
          const { top, bottom, right } = button.current!.getBoundingClientRect();
          const el = menu.current!;
          el.style.right = `${Math.max(8, document.documentElement.clientWidth - right - 8)}px`;
          // Upwards where there's more room above.
          const up = window.innerHeight - bottom < 380 && top > window.innerHeight - bottom;
          el.style.top = up ? "auto" : `${bottom + 4}px`;
          el.style.bottom = up ? `${window.innerHeight - top + 4}px` : "auto";
          el.style.maxHeight = `${(up ? top : window.innerHeight - bottom) - 16}px`;
        }}
        onToggle={(e) => {
          if (e.newState === "closed") setView("all");
        }}
        className="fixed inset-auto m-0 w-64 max-w-[calc(100vw-1rem)] overflow-y-auto rounded-xl border border-line bg-panel p-1.5 text-ink shadow-xl"
      >
        {view === "removing" ? (
          <>
            <p className="px-3 pt-2 pb-1">Remove “{titleOf(book)}”?</p>
            <Choice onClick={() => (close(), void removeFile(book.id))}>Only from this device</Choice>
            <Choice danger onClick={() => void removeAll()}>
              Delete everywhere…
            </Choice>
            <Choice onClick={() => setView("all")}>Keep it</Choice>
          </>
        ) : (
          <>
            <p className="px-3 pt-1.5 pb-0.5 text-[15px] text-muted">Folders</p>
            {folders.map((folder) => {
              const inside = folder.items.includes(book.id);
              return (
                <button
                  key={folder.id}
                  role="checkbox"
                  aria-checked={inside}
                  className="flex min-h-11 w-full items-center gap-2.5 rounded-lg px-3 text-left hover:bg-tint"
                  onClick={() => void fileBook(folder.id, book.id, !inside)}
                >
                  <span
                    className={`grid size-5 shrink-0 place-items-center rounded-[5px] border-2 ${inside ? "border-leaf bg-leaf text-on-leaf" : "border-edge text-transparent"}`}
                  >
                    <TickIcon size={13} />
                  </span>
                  <span className="truncate">{folder.name}</span>
                </button>
              );
            })}
            {view === "naming" ? (
              <NameForm
                name="New folder"
                onSave={(name) => {
                  void addFolder(BOOKS, name, [book.id]);
                  setView("all");
                }}
                onCancel={() => setView("all")}
              />
            ) : (
              <Choice onClick={() => setView("naming")}>
                <PlusIcon />
                New folder
              </Choice>
            )}
            <hr className="my-1.5 border-line" />
            <Choice onClick={() => (close(), setDressing(true))}>Customize cover</Choice>
            {book.lastReadAt !== null && (
              <Choice onClick={() => (close(), void db.books.update(book.id, { finished: !finished }))}>
                {finished ? "Reading again" : "Mark as finished"}
              </Choice>
            )}
            {onShift && (
              <>
                <Choice onClick={() => onShift(-1)}>Move earlier</Choice>
                <Choice onClick={() => onShift(1)}>Move later</Choice>
              </>
            )}
            <Choice danger onClick={() => (synced && hasFile ? setView("removing") : void removeAll())}>
              Remove…
            </Choice>
          </>
        )}
      </div>
      {dressing && <CoverEditor book={book} onClose={() => setDressing(false)} />}
    </span>
  );
}

function Choice({ danger, onClick, children }: { danger?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      className={`flex min-h-11 w-full items-center gap-2.5 rounded-lg px-3 text-left font-semibold hover:bg-tint ${danger ? "text-danger" : ""}`}
      onClick={onClick}
    >
      {children}
    </button>
  );
}
