"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useState } from "react";
import { db } from "@/lib/db";
import type { Book } from "@/lib/types";

/** The book's own cover, or a plain one made from its title. */
export function Cover({ book, className = "" }: { book: Book; className?: string }) {
  // Undefined while loading, and null if the book has no cover.
  const cover = useLiveQuery(async () => (await db.covers.get(book.id))?.image ?? null, [book.id]);
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!cover) return;
    const next = URL.createObjectURL(cover);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [cover]);

  if (cover !== null) {
    return (
      <div className={`overflow-hidden bg-line ${className}`}>
        {/* A picture from the reader's own file, so there is nothing for next/image to optimise. */}
        {url && <img src={url} alt="" className="h-full w-full object-cover" />}
      </div>
    );
  }
  return (
    <div className={`flex items-end bg-[#1e3340] p-3 text-white ${className}`} aria-hidden>
      <span className="line-clamp-4 font-serif text-lg leading-tight font-semibold">{book.title}</span>
    </div>
  );
}
