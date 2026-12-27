"use client";

import { useLiveQuery } from "dexie-react-hooks";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type DragEvent, useRef, useState } from "react";
import { addBook, db, removeBook } from "@/lib/db";
import { BookError, parseEpub } from "@/lib/epub";
import { progress } from "@/lib/text";
import type { Book } from "@/lib/types";
import { Cover } from "./Cover";
import { DisplaySettings } from "./DisplaySettings";

const SAMPLE = "/samples/hound-of-the-baskervilles.epub";

export function Library() {
  const router = useRouter();
  const books = useLiveQuery(() => db.books.toArray());
  const picker = useRef<HTMLInputElement>(null);
  const [opening, setOpening] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function open(load: () => Promise<Blob>) {
    if (opening) return;
    setOpening(true);
    setError(null);
    try {
      const id = await addBook(await parseEpub(await load()));
      // Ask the browser not to clear the library when it runs low on space.
      void navigator.storage?.persist?.();
      router.push(`/read/${id}`);
    } catch (e) {
      if (!(e instanceof BookError)) console.error(e);
      setError(
        e instanceof BookError
          ? e.message
          : e instanceof DOMException && e.name === "QuotaExceededError"
            ? "There isn’t enough storage space in this browser to add that book."
            : "Something went wrong opening that book. Please try again.",
      );
      setOpening(false);
    }
  }

  function openFile(file: File | undefined) {
    if (!file) return;
    if (!/\.epub$/i.test(file.name)) {
      setError("TaleLeaf opens EPUB files for now. PDF support is planned.");
      return;
    }
    void open(async () => file);
  }

  const openSample = () =>
    open(async () => {
      const response = await fetch(SAMPLE);
      if (!response.ok) throw new Error(`Sample book: ${response.status}`);
      return response.blob();
    });

  function onDrop(event: DragEvent) {
    event.preventDefault();
    setDragging(false);
    openFile(event.dataTransfer.files[0]);
  }

  const shelf = [...(books ?? [])].sort((a, b) => (b.lastReadAt ?? b.addedAt) - (a.lastReadAt ?? a.addedAt));
  const [current, ...others] = shelf;

  return (
    <div
      className={`min-h-dvh ${dragging ? "outline-4 -outline-offset-8 outline-leaf outline-dashed" : ""}`}
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
      }}
      onDrop={onDrop}
    >
      <div className="mx-auto max-w-5xl px-5 pt-6 pb-16 sm:px-8">
        <header className="mb-10 flex items-center justify-between gap-4">
          <h1 className="font-serif text-2xl font-semibold text-leaf">TaleLeaf</h1>
          <input
            ref={picker}
            type="file"
            accept=".epub,application/epub+zip"
            aria-label="Choose an EPUB file"
            className="hidden"
            onChange={(e) => {
              openFile(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <div className="flex items-center gap-3">
            <DisplaySettings />
            {shelf.length > 0 && (
              <button className="btn-main" disabled={opening} onClick={() => picker.current?.click()}>
                {opening ? "Opening…" : "Add a book"}
              </button>
            )}
          </div>
        </header>

        {error && (
          <p role="alert" className="mb-8 rounded-xl bg-notice px-5 py-4">
            {error}
          </p>
        )}

        {books && !current && (
          <section className="rounded-2xl border-2 border-dashed border-edge px-6 py-16 text-center">
            <h2 className="font-serif text-3xl font-semibold">Add your first book</h2>
            <p className="mx-auto mt-3 max-w-md text-lg text-muted">
              Drop an EPUB file here, or choose one from your device. Your books are kept in this browser. Their text is
              only sent to Claude if you start a book’s story guide or ask a question about it.
            </p>
            <div className="mt-7 flex flex-wrap justify-center gap-3">
              <button className="btn-main" disabled={opening} onClick={() => picker.current?.click()}>
                {opening ? "Opening…" : "Choose a file"}
              </button>
              <button className="btn-plain" disabled={opening} onClick={openSample}>
                Try The Hound of the Baskervilles
              </button>
            </div>
          </section>
        )}

        {current && <CurrentBook book={current} />}

        {others.length > 0 && (
          <section className="mt-12">
            <h2 className="mb-4 text-xl font-semibold">Also on your shelf</h2>
            <ul className="grid gap-4 sm:grid-cols-2">
              {others.map((book) => (
                <li key={book.id} className="flex gap-4 rounded-xl bg-panel p-4">
                  <Cover book={book} className="h-32 w-[86px] shrink-0 rounded-md" />
                  <div className="flex min-w-0 flex-1 flex-col">
                    <Link href={`/read/${book.id}`} className="text-lg leading-snug font-semibold hover:underline">
                      {book.title}
                    </Link>
                    <span className="text-muted">{book.author}</span>
                    <div className="mt-auto flex items-center justify-between gap-2">
                      <span className="text-sm text-muted">{progressLabel(book)}</span>
                      <RemoveButton book={book} />
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}

function CurrentBook({ book }: { book: Book }) {
  const started = book.lastReadAt !== null;
  const share = progress(book.chapterLengths, book.marker);
  return (
    <section className="flex flex-col gap-6 rounded-2xl bg-panel p-6 sm:flex-row sm:items-center sm:gap-8">
      <Cover book={book} className="h-64 w-[171px] shrink-0 rounded-lg" />
      <div className="min-w-0 flex-1">
        <h2 className="font-serif text-3xl leading-tight font-semibold">{book.title}</h2>
        <p className="mt-1 text-lg text-muted">{book.author}</p>
        <div className="mt-6 h-2 max-w-sm rounded-full bg-line" aria-hidden>
          <div className="h-2 rounded-full bg-leaf" style={{ width: `${share * 100}%` }} />
        </div>
        <p className="mt-2 text-muted">{progressLabel(book)}</p>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Link href={`/read/${book.id}`} className="btn-main">
            {started ? "Continue reading" : "Start reading"}
          </Link>
          <RemoveButton book={book} />
        </div>
      </div>
    </section>
  );
}

function RemoveButton({ book }: { book: Book }) {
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
    <span className="flex items-center gap-1">
      <button
        autoFocus
        className="min-h-11 rounded-lg px-3 font-semibold text-danger hover:underline"
        onClick={() => void removeBook(book.id)}
      >
        {notes ? `Remove book and ${notes === 1 ? "1 note" : `${notes} notes`}` : "Remove book"}
      </button>
      <button className="min-h-11 rounded-lg px-3 hover:underline" onClick={() => setAsking(false)}>
        Keep
      </button>
    </span>
  );
}

function progressLabel(book: Book): string {
  if (book.lastReadAt === null) return "Not started";
  const share = progress(book.chapterLengths, book.marker);
  return share === 1 ? "Finished" : `${Math.min(99, Math.round(share * 100))}% read`;
}
