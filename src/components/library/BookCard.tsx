"use client";

import { useLiveQuery } from "dexie-react-hooks";
import Link from "next/link";
import type { ReactNode } from "react";
import { authorOf, percentRead, progressLabel, stateOf, titleOf } from "@/lib/books";
import { db } from "@/lib/db";
import { lastTime } from "@/lib/last-time";
import type { Book, Folder } from "@/lib/types";
import { useSettings } from "@/lib/use-settings";
import { Cover } from "../Cover";
import { HeartIcon, TickIcon } from "../icons";
import { BookMenu } from "./BookMenu";

const COVER = "rounded-md shadow-[0_18px_30px_-16px_rgb(0_0_0/0.45)]";

interface Props {
  book: Book;
  hasFile: boolean;
  folders: Folder[];
  onAddFile: () => void;
  onShift?: (by: -1 | 1) => void;
}

/** A book on the shelf. */
export function BookCard({ book, hasFile, folders, onAddFile, onShift }: Props) {
  return (
    <div className="reveal relative flex min-w-0 flex-col">
      <div className="relative">
        <Open book={book} hasFile={hasFile}>
          <Cover book={book} room className={`aspect-[2/3] w-full ${COVER} ${hasFile ? "" : "opacity-55"}`} />
        </Open>
        <Favorite book={book} />
      </div>
      <div className="mt-3 flex items-start gap-1">
        <div className="min-w-0 flex-1">
          <h3 className="line-clamp-2 leading-snug font-semibold">{titleOf(book)}</h3>
          <p className="truncate text-sm text-muted">{authorOf(book)}</p>
        </div>
        <span className="-mt-1 -mr-1.5">
          <BookMenu book={book} hasFile={hasFile} folders={folders} onShift={onShift} />
        </span>
      </div>
      <Progress book={book} />
      {!hasFile && <AddFile book={book} onClick={onAddFile} />}
    </div>
  );
}

/** A book that's being read, with a reminder of where it was left. */
export function CurrentCard({ book, hasFile, folders, onAddFile }: Props) {
  const { numbers } = useSettings();
  const last = useLiveQuery(() => lastTime(book, numbers), [book.id, book.marker, numbers]);
  return (
    <article className="reveal @container h-full rounded-xl border border-line p-4 sm:p-5">
      <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-5">
        <div className="relative w-28 self-start sm:w-34 @xl:row-span-2">
          <Open book={book} hasFile={hasFile}>
            <Cover book={book} room className={`aspect-[2/3] w-full ${COVER} ${hasFile ? "" : "opacity-55"}`} />
          </Open>
          <Favorite book={book} />
        </div>
        <div className="flex flex-col">
          <div className="flex items-start gap-1">
            <div className="min-w-0 flex-1">
              <h3 className="line-clamp-3 font-serif text-xl leading-tight font-semibold">{titleOf(book)}</h3>
              <p className="mt-0.5 truncate text-muted">{authorOf(book)}</p>
            </div>
            <span className="-mt-1 -mr-1.5">
              <BookMenu book={book} hasFile={hasFile} folders={folders} />
            </span>
          </div>
          <Progress book={book} />
          {/* Before the reminder, which can be long, so that it shows without scrolling. */}
          <div className="mt-auto pt-3">
            {hasFile ? (
              <Link href={`/read/${book.id}`} draggable={false} className="btn-main px-5">
                Continue reading
              </Link>
            ) : (
              <button className="btn-main px-5" onClick={onAddFile}>
                Add its file
              </button>
            )}
          </div>
        </div>
        {hasFile && last && (
          <div className="mt-4 @max-xl:col-span-2">
            <p className="text-[15px] font-semibold text-muted">
              {last.kind === "story" ? "What happened last" : "Where you stopped"}
              {last.chapter && `, ${last.chapter}`}
            </p>
            <p
              // The last words are the ones that matter there, so they're never cut off.
              className={`mt-0.5 font-serif text-[16.5px] leading-normal ${last.kind === "story" ? "line-clamp-6" : ""}`}
              title={last.text}
            >
              {last.text}
            </p>
          </div>
        )}
        {!hasFile && (
          <p className="mt-4 text-[15px] @max-xl:col-span-2">
            You added this on another device. Add the same file here to carry on.
          </p>
        )}
      </div>
    </article>
  );
}

function Open({ book, hasFile, children }: { book: Book; hasFile: boolean; children: ReactNode }) {
  if (!hasFile) return <div>{children}</div>;
  return (
    <Link href={`/read/${book.id}`} draggable={false} aria-label={`Read ${titleOf(book)}`} className="block rounded-md">
      {children}
    </Link>
  );
}

function Favorite({ book }: { book: Book }) {
  const on = !!book.favorite;
  return (
    <button
      data-still
      aria-pressed={on}
      aria-label={`Favorite ${titleOf(book)}`}
      title={on ? "Remove from favorites" : "Add to favorites"}
      // Dark behind it, so that it shows on any cover.
      className={`absolute right-1.5 bottom-1.5 grid size-9 place-items-center rounded-full bg-black/45 text-white before:absolute before:-inset-1 hover:bg-black/65 ${on ? "" : "on-hover"}`}
      onClick={() => void db.books.update(book.id, { favorite: on ? undefined : true })}
    >
      <HeartIcon on={on} />
    </button>
  );
}

/** How far through a book is, as a bar and in words. */
export function Progress({ book }: { book: Book }) {
  const state = stateOf(book);
  return (
    <div className="mt-2">
      <div className="h-1.5 rounded-full bg-line" aria-hidden>
        <div className="h-1.5 rounded-full bg-leaf" style={{ width: `${percentRead(book)}%` }} />
      </div>
      <p className={`mt-1 flex items-center gap-1 text-sm ${state === "finished" ? "text-leaf" : "text-muted"}`}>
        {state === "finished" && <TickIcon size={13} />}
        {progressLabel(book)}
      </p>
    </div>
  );
}

function AddFile({ book, onClick }: { book: Book; onClick: () => void }) {
  return (
    <button
      data-still
      className="min-h-11 self-start text-left font-semibold text-leaf hover:underline"
      aria-label={`Add the file for ${titleOf(book)}`}
      onClick={onClick}
    >
      Add its file
    </button>
  );
}
