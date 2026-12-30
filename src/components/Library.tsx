"use client";

import { useLiveQuery } from "dexie-react-hooks";
import Link from "next/link";
import { type DragEvent, useRef, useState } from "react";
import { useAccount } from "@/lib/account";
import { db, removeBook, removeFile } from "@/lib/db";
import { progress } from "@/lib/text";
import type { Book } from "@/lib/types";
import { useOpenBook } from "@/lib/use-open-book";
import { Cover } from "./Cover";
import { Backdrop } from "./Backdrop";
import { Logo } from "./Logo";
import { useOnline } from "./Offline";
import { SettingsMenu } from "./SettingsMenu";

export function Library() {
  const books = useLiveQuery(() => db.books.toArray());
  const files = useLiveQuery(async () => new Set(await db.texts.toCollection().primaryKeys()));
  const picker = useRef<HTMLInputElement>(null);
  /** The book whose file is being picked, if it came from another device. */
  const wanted = useRef<Book | null>(null);
  const { opening, error, openFile, openSample } = useOpenBook();
  const [dragging, setDragging] = useState(false);

  function pick(book: Book | null = null) {
    wanted.current = book;
    picker.current?.click();
  }

  function onDrop(event: DragEvent) {
    event.preventDefault();
    setDragging(false);
    openFile(event.dataTransfer.files[0]);
  }

  const shelf = [...(books ?? [])].sort((a, b) => (b.lastReadAt ?? b.addedAt) - (a.lastReadAt ?? a.addedAt));
  // A finished book only comes first if there's nothing else to read.
  const current = shelf.find((b) => shelfOf(b) !== "finished") ?? shelf[0];
  const others = shelf.filter((b) => b !== current);
  const online = useOnline();

  return (
    <div
      className={`relative isolate min-h-dvh bg-page ${dragging ? "outline-4 -outline-offset-8 outline-leaf outline-dashed" : ""}`}
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
      }}
      onDrop={onDrop}
    >
      <Backdrop column={1010} corner={shelf.length > 0} />
      <div className="mx-auto flex min-h-dvh max-w-5xl flex-col px-5 sm:px-8">
        <header className="flex items-center justify-between gap-4 py-5">
          <Link href="/" className="inline-flex min-h-11 items-center" aria-label="TaleLeaf home">
            <Logo />
          </Link>
          <input
            ref={picker}
            type="file"
            accept=".epub,application/epub+zip"
            aria-label="Choose an EPUB file"
            className="hidden"
            onChange={(e) => {
              openFile(e.target.files?.[0], wanted.current);
              e.target.value = "";
            }}
          />
          <div className="flex items-center gap-2">
            <nav className="flex items-center max-sm:hidden">
              <Link href="/" className="btn-quiet">
                Home
              </Link>
              <Link href="/library" aria-current="page" className="btn-quiet text-leaf">
                Library
              </Link>
            </nav>
            <SettingsMenu />
            {shelf.length > 0 && (
              <button className="btn-main" disabled={opening} onClick={() => pick()}>
                {opening ? "Opening…" : "Add a book"}
              </button>
            )}
          </div>
        </header>

        {!online && (
          <p role="status" className="mb-6 rounded-xl bg-notice px-5 py-3">
            You’re offline. You can still read and take notes. Asking questions and new parts of the guide need a
            connection.
          </p>
        )}
        {error && (
          <p role="alert" className="mb-8 rounded-xl bg-notice px-5 py-4">
            {error}
          </p>
        )}

        <h1 className="sr-only">Library</h1>
        <main className="flex-1 pt-8 pb-20 sm:pt-14">
          {books && !current && (
            <section className="mx-auto max-w-xl pt-[8vh] text-center">
              <h2 className="font-serif text-4xl font-medium tracking-tight sm:text-5xl">Add your first book</h2>
              <p className="mt-4 text-lg text-muted">
                Drop an EPUB file anywhere on this page, or choose one. It stays on this device, and its text only goes
                to an AI if you connect one and use it.
              </p>
              <div className="mt-8 flex flex-wrap justify-center gap-3">
                <button className="btn-main px-6" disabled={opening} onClick={() => pick()}>
                  {opening ? "Opening…" : "Choose a file"}
                </button>
                <button className="btn-plain px-6" disabled={opening} onClick={openSample}>
                  Try a sample book
                </button>
              </div>
            </section>
          )}

          {current && files && (
            <CurrentBook book={current} hasFile={files.has(current.id)} onAddFile={() => pick(current)} />
          )}

          {files &&
            SHELVES.map(({ id, name }) => {
              const books = others.filter((b) => shelfOf(b) === id);
              return (
                books.length > 0 && (
                  <section key={id} className="mt-16 border-t border-line pt-9">
                    <h2 className="mb-7 font-serif text-2xl font-medium tracking-tight">
                      {name}
                      <span className="ml-2.5 font-sans text-base font-normal text-muted">{books.length}</span>
                    </h2>
                    <ul className="grid grid-cols-2 gap-x-6 gap-y-10 sm:grid-cols-3 md:grid-cols-4">
                      {books.map((book) => (
                        <ShelfBook
                          key={book.id}
                          book={book}
                          hasFile={files.has(book.id)}
                          onAddFile={() => pick(book)}
                        />
                      ))}
                    </ul>
                  </section>
                )
              );
            })}
        </main>

        <footer className="flex gap-6 border-t border-line py-3 text-muted">
          <Link href="/" className="inline-flex min-h-11 items-center hover:text-ink hover:underline">
            About TaleLeaf
          </Link>
          <Link href="/privacy" className="inline-flex min-h-11 items-center hover:text-ink hover:underline">
            Privacy
          </Link>
        </footer>
      </div>
    </div>
  );
}

const SHELVES = [
  { id: "reading", name: "Reading" },
  { id: "next", name: "Not started" },
  { id: "finished", name: "Finished" },
] as const;

/** Where a book goes, unless the reader has said otherwise. */
export function shelfOf(book: Book): (typeof SHELVES)[number]["id"] {
  if (book.finished ?? progress(book.chapterLengths, book.marker) === 1) return "finished";
  return book.lastReadAt === null ? "next" : "reading";
}

const COVER = "rounded-md shadow-[0_18px_30px_-16px_rgb(0_0_0/0.45)]";

function CurrentBook({ book, hasFile, onAddFile }: { book: Book; hasFile: boolean; onAddFile: () => void }) {
  const started = book.lastReadAt !== null;
  const share = progress(book.chapterLengths, book.marker);
  return (
    <section className="flex flex-col gap-8 sm:flex-row sm:items-center sm:gap-14">
      <Cover book={book} className={`aspect-[2/3] w-44 shrink-0 sm:w-60 ${COVER}`} />
      <div className="min-w-0 flex-1">
        <h2 className="max-w-xl font-serif text-4xl leading-[1.08] font-medium tracking-tight text-balance sm:text-5xl">
          {book.title}
        </h2>
        <p className="mt-3 text-lg text-muted">{book.author}</p>
        <div className="mt-8 flex max-w-sm items-center gap-4">
          <div className="h-1 flex-1 rounded-full bg-line" aria-hidden>
            <div className="h-1 rounded-full bg-leaf" style={{ width: `${share * 100}%` }} />
          </div>
          <p className="text-muted">{progressLabel(book)}</p>
        </div>
        {!hasFile && (
          <p className="mt-5 max-w-md">
            You added this on another device. Book files stay where you add them, so add the same file here to carry on
            from your place.
          </p>
        )}
        <div className="mt-8 flex flex-wrap items-center gap-2">
          {hasFile ? (
            <Link href={`/read/${book.id}`} className="btn-main px-6">
              {started ? "Continue reading" : "Start reading"}
            </Link>
          ) : (
            <button className="btn-main px-6" onClick={onAddFile}>
              Add its file
            </button>
          )}
          <FinishButton book={book} />
          <RemoveButton book={book} hasFile={hasFile} />
        </div>
      </div>
    </section>
  );
}

function ShelfBook({ book, hasFile, onAddFile }: { book: Book; hasFile: boolean; onAddFile: () => void }) {
  const cover = <Cover book={book} className={`aspect-[2/3] w-full ${COVER}`} />;
  return (
    <li className="flex min-w-0 flex-col">
      {hasFile ? (
        <Link href={`/read/${book.id}`} className="group rounded-md">
          {cover}
          <span className="mt-4 block leading-snug font-semibold group-hover:underline">{book.title}</span>
        </Link>
      ) : (
        <>
          <div className="opacity-55">{cover}</div>
          <span className="mt-4 block leading-snug font-semibold">{book.title}</span>
        </>
      )}
      <span className="text-sm text-muted">{book.author}</span>
      <span className="mt-1 text-sm text-muted">{progressLabel(book)}</span>
      {!hasFile && (
        <button
          className="min-h-11 self-start text-left font-semibold text-leaf hover:underline"
          aria-label={`Add the file for ${book.title}`}
          onClick={onAddFile}
        >
          Add its file
        </button>
      )}
      <span className="-ml-3 flex flex-col items-start text-sm">
        <FinishButton book={book} />
        <RemoveButton book={book} hasFile={hasFile} />
      </span>
    </li>
  );
}

function FinishButton({ book }: { book: Book }) {
  if (book.lastReadAt === null) return null;
  const finished = shelfOf(book) === "finished";
  return (
    <button
      className="min-h-11 rounded-lg px-3 text-muted hover:text-ink hover:underline"
      onClick={() => void db.books.update(book.id, { finished: !finished })}
    >
      {finished ? "Reading again" : "Mark as finished"}
    </button>
  );
}

function RemoveButton({ book, hasFile }: { book: Book; hasFile: boolean }) {
  const synced = useAccount().status === "in";
  const [asking, setAsking] = useState(false);
  const notes = useLiveQuery(() => db.notes.where("bookId").equals(book.id).count(), [book.id]);
  if (!asking) {
    return (
      <button
        className="min-h-11 rounded-lg px-3 text-muted hover:text-ink hover:underline"
        aria-label={`Remove ${book.title}`}
        onClick={() => setAsking(true)}
      >
        Remove
      </button>
    );
  }
  return (
    <span className="flex flex-wrap items-center gap-x-1">
      {synced && hasFile && (
        <button
          autoFocus
          className="min-h-11 rounded-lg px-3 text-left font-semibold hover:underline"
          onClick={() => {
            setAsking(false);
            void removeFile(book.id);
          }}
        >
          Remove from this device
        </button>
      )}
      <button
        autoFocus={!(synced && hasFile)}
        className="min-h-11 rounded-lg px-3 text-left font-semibold text-danger hover:underline"
        onClick={() => void removeBook(book.id)}
      >
        {synced ? "Delete everywhere" : "Remove book"}
        {notes ? (synced ? ", with " : " and ") + (notes === 1 ? "1 note" : `${notes} notes`) : ""}
      </button>
      <button className="min-h-11 rounded-lg px-3 hover:underline" onClick={() => setAsking(false)}>
        Keep
      </button>
    </span>
  );
}

function progressLabel(book: Book): string {
  if (book.lastReadAt === null) return "Not started";
  if (book.finished) return "Finished";
  const share = progress(book.chapterLengths, book.marker);
  return share === 1 ? "Finished" : `${Math.min(99, Math.round(share * 100))}% read`;
}
