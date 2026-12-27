"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { db } from "@/lib/db";
import type { Book, Chapter } from "@/lib/types";
import { Reader } from "./Reader";

type State = { status: "loading" | "missing" | "broken" } | { status: "ready"; book: Book; chapters: Chapter[] };

export function ReaderScreen({ bookId }: { bookId: string }) {
  const [state, setState] = useState<State>({ status: "loading" });

  useEffect(() => {
    let live = true;
    Promise.all([db.books.get(bookId), db.texts.get(bookId)]).then(
      ([book, text]) => {
        if (live) setState(book && text ? { status: "ready", book, chapters: text.chapters } : { status: "missing" });
      },
      (error) => {
        console.error(error);
        if (live) setState({ status: "broken" });
      },
    );
    return () => {
      live = false;
    };
  }, [bookId]);

  if (state.status === "ready") return <Reader key={state.book.id} book={state.book} chapters={state.chapters} />;

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-5 bg-page px-6 text-center">
      {state.status === "loading" ? (
        <p className="text-muted">Opening your book…</p>
      ) : (
        <>
          <h1 className="font-serif text-2xl font-semibold">
            {state.status === "missing" ? "We can’t find that book" : "We couldn’t open your book"}
          </h1>
          <p className="max-w-sm text-muted">
            {state.status === "missing"
              ? "Books are kept in the browser where you added them."
              : "Your browser couldn’t read its storage, often because the disk is nearly full. Free up some space, close every browser window, then try again."}
          </p>
          <Link href="/" className="btn-main">
            Go to your library
          </Link>
        </>
      )}
    </main>
  );
}
