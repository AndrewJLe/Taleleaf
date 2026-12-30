"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useState } from "react";
import { authorOf, coverColor, titleOf } from "@/lib/books";
import { db } from "@/lib/db";
import { css } from "@/lib/shade";
import type { Book, Shade } from "@/lib/types";

/** The book's own cover, or a plain one made from its title. */
export function Cover({ book, room, className = "" }: { book: Book; room?: boolean; className?: string }) {
  // Undefined while loading, and null if the book has no cover.
  const cover = useLiveQuery(async () => (await db.covers.get(book.id))?.image ?? null, [book.id]);
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!cover) return;
    const next = URL.createObjectURL(cover);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [cover]);

  if (cover !== null && !book.look?.plain) {
    return (
      <div className={`overflow-hidden bg-line ${className}`}>
        {/* A picture from the reader's own file, so there is nothing for next/image to optimise. */}
        {url && <img src={url} alt="" draggable={false} className="h-full w-full object-cover" />}
      </div>
    );
  }
  return (
    <PlainCover
      title={titleOf(book)}
      author={authorOf(book)}
      color={coverColor(book)}
      room={room}
      className={className}
    />
  );
}

/** Text is sized by the cover's own width, so that it looks the same small or large. */
export function PlainCover({
  title,
  author,
  color,
  room,
  className = "",
}: {
  title: string;
  author: string;
  color: Shade;
  /** Keeps the bottom right corner free for a button. */
  room?: boolean;
  className?: string;
}) {
  return (
    <div className={`@container text-white ${className}`} style={{ background: css(color) }} aria-hidden>
      <div className="flex h-full flex-col justify-between p-[9cqw] text-left">
        <span className="line-clamp-5 font-serif text-[11cqw] leading-[1.22] font-semibold wrap-break-word">
          {title}
        </span>
        <span className={`line-clamp-2 text-[8.6cqw] leading-snug font-medium ${room ? "pr-9" : ""}`}>{author}</span>
      </div>
    </div>
  );
}
