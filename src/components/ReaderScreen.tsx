"use client";

import Link from "next/link";
import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useState } from "react";
import { catchUp } from "@/lib/account";
import { db } from "@/lib/db";
import { prepareSample } from "@/lib/sample";
import type { Book, Chapter, Extras } from "@/lib/types";
import { BookId } from "@/lib/use-themes";
import { Backdrop } from "./Backdrop";
import { Reader } from "./Reader";
import { Spring } from "./Spring";

type State =
  | { status: "loading" | "missing" | "no-file" | "broken" }
  | { status: "ready"; book: Book; chapters: Chapter[]; extras?: Extras };

export function ReaderScreen({ bookId }: { bookId: string }) {
  const [state, setState] = useState<State>({ status: "loading" });

  useEffect(() => {
    let live = true;
    // Someone may have read on elsewhere, so check before showing a page.
    catchUp()
      // The book still opens if its guide can't be fetched.
      .then(() => prepareSample(bookId).catch((e) => console.error("Could not add the sample guide", e)))
      .then(() => Promise.all([db.books.get(bookId), db.texts.get(bookId)]))
      .then(
        ([book, text]) => {
          if (!live) return;
          if (book && text) setState({ status: "ready", book, chapters: text.chapters, extras: text.extras });
          else setState({ status: book ? "no-file" : "missing" });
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

  // It can be deleted from another tab or device while it's open.
  const gone = useLiveQuery(async () => !(await db.books.get(bookId)), [bookId]);
  if (state.status === "ready" && gone) return <Message status="missing" />;
  if (state.status === "ready")
    return (
      <BookId value={state.book.id}>
        <Reader key={state.book.id} book={state.book} chapters={state.chapters} extras={state.extras} />
      </BookId>
    );

  return <Message status={state.status} />;
}

const MESSAGES = {
  missing: ["We can’t find that book", "It may have been removed, or added in a different browser."],
  "no-file": [
    "This book’s file isn’t on this device",
    "Your place and notes are here, but book files stay on the device where you added them. Add the same file from your library to carry on.",
  ],
  broken: [
    "We couldn’t open your book",
    "Your browser couldn’t read its storage, often because the disk is nearly full. Free up some space, close every browser window, then try again.",
  ],
} as const;

function Message({ status }: { status: "loading" | keyof typeof MESSAGES }) {
  return (
    <main className="relative isolate flex min-h-dvh flex-col items-center justify-center gap-5 bg-page px-6 text-center">
      {status !== "loading" && <Backdrop column={440} />}
      {status === "loading" ? (
        // Most books open before there's time to see him.
        <div className="spring-late flex flex-col items-center gap-2">
          <Spring mood="reading" size={132} />
          <p className="text-muted">Opening your book…</p>
        </div>
      ) : (
        <>
          <Spring mood="sorry" size={148} className="-mb-2" />
          <h1 className="font-serif text-2xl font-semibold">{MESSAGES[status][0]}</h1>
          <p className="max-w-sm text-muted">{MESSAGES[status][1]}</p>
          <Link href="/library" className="btn-main">
            Go to your library
          </Link>
        </>
      )}
    </main>
  );
}
