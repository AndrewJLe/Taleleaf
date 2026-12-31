"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { isBackupName } from "./backup";
import { showBackup } from "./show-backup";
import { addBook } from "./db";
import { SAMPLE } from "./sample";
import { BookError, parseEpub } from "./epub";
import { isFull } from "./storage";
import type { Book } from "./types";

/** Adds a book and goes to it, or says why that didn't work. */
export function useOpenBook() {
  const router = useRouter();
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function open(load: () => Promise<Blob>, book?: Book | null) {
    if (opening) return;
    setOpening(true);
    setError(null);
    try {
      const id = await addBook(await parseEpub(await load()), book?.id);
      if (!id) {
        throw new BookError(
          `That file isn’t the same as your copy of ${book?.title}. Notes only fit the exact file they were made in, so choose that one. To add this one as a separate book, choose Add a book.`,
        );
      }
      // Ask the browser not to clear the library when it runs low on space.
      void navigator.storage?.persist?.();
      router.push(`/read/${id}`);
    } catch (e) {
      if (!(e instanceof BookError)) console.error(e);
      setError(
        e instanceof BookError
          ? e.message
          : isFull(e)
            ? "There isn’t enough storage space in this browser to add that book."
            : "Something went wrong opening that book. Please try again.",
      );
      setOpening(false);
    }
  }

  return {
    opening,
    error,
    /** Opens a file. Give a book if it should be that book's file. */
    openFile(file: File | undefined, book?: Book | null) {
      if (!file) return;
      if (isBackupName(file.name)) return showBackup(file);
      if (/\.epub$/i.test(file.name)) void open(async () => file, book);
      else setError("TaleLeaf opens EPUB files for now. PDF support is planned.");
    },
    openSample: () =>
      void open(async () => {
        const response = await fetch(SAMPLE.file);
        if (!response.ok) throw new Error(`Sample book: ${response.status}`);
        return response.blob();
      }),
  };
}
