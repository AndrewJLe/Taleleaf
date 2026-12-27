"use client";

import { useEffect, useState } from "react";
import type { Book } from "@/lib/types";

/** The book's own cover, or a plain one made from its title. */
export function Cover({ book, className = "" }: { book: Book; className?: string }) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!book.cover) return;
    const next = URL.createObjectURL(book.cover);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [book.cover]);

  if (book.cover) {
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
