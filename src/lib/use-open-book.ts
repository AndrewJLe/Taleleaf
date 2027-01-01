"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { addBooks, endAdding, isAdding, useAdding, whyNot } from "./add-books";
import { isBackupName } from "./backup";
import { showBackup } from "./show-backup";
import { addBook } from "./db";
import { SAMPLE } from "./sample";
import { BookError, parseEpub } from "./epub";
import { type Refusal, wrongFile } from "./refusals";
import type { Book } from "./types";

/** Adds a book and goes to it, or says why that didn't work. `onRefused` is for files that take some explaining. */
export function useOpenBook(onRefused?: (refusal: Refusal) => void) {
  const router = useRouter();
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const adding = !!useAdding()?.now;

  async function open(load: () => Promise<Blob>, book?: Book | null) {
    if (opening) return;
    setOpening(true);
    setError(null);
    endAdding();
    try {
      const id = await addBook(await parseEpub(await load()), book?.id);
      if (!id) {
        throw new BookError(
          `That file isn’t the same as your copy of ${book?.title}. Notes only fit the exact file they were made in, so choose that one. To add this one as a separate book, choose Add books.`,
        );
      }
      // Ask the browser not to clear the library when it runs low on space.
      void navigator.storage?.persist?.();
      router.push(`/read/${id}`);
    } catch (e) {
      fail(e);
      setOpening(false);
    }
  }

  function fail(e: unknown) {
    if (onRefused && e instanceof BookError && e.refusal) onRefused(e.refusal);
    else setError(whyNot(e));
  }

  function openFile(file: File | undefined, book?: Book | null) {
    if (!file) return;
    if (isBackupName(file.name)) return showBackup(file);
    if (/\.epub$/i.test(file.name)) void open(async () => file, book);
    else {
      endAdding();
      setError(null);
      fail(wrongFile(file.name));
    }
  }

  return {
    /** Whether one book is being opened. */
    opening,
    /** Whether any are being opened or added. */
    busy: opening || adding,
    error,
    /** Opens a file. Give a book if it should be that book's file. */
    openFile,
    /** Opens a book chosen by itself. Several are added to the library, which stays open. */
    openFiles(files: File[]) {
      if (opening) return;
      // One that comes while others are being added joins them, as opening it would leave the library.
      if (files.length === 1 && !isAdding()) return openFile(files[0]);
      setError(null);
      void addBooks(files);
    },
    openSample: () =>
      void open(async () => {
        const response = await fetch(SAMPLE.file);
        if (!response.ok) throw new Error(`Sample book: ${response.status}`);
        return response.blob();
      }),
  };
}
