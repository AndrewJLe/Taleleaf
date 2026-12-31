import type { ReactNode } from "react";
import { SHOW_NAMES } from "@/lib/public-profile";
import type { Shade, Show } from "@/lib/types";
import { PlainCover } from "./Cover";
import { Face } from "./ProfileButton";

/** The top of a profile: who it is, and how many books they've read. */
export function ProfileHead({
  name,
  title,
  counts,
  friend,
}: {
  name: string;
  /** Shown in place of the name, where it can be changed. */
  title?: ReactNode;
  counts: { show: Show; count: number }[];
  /** Who's standing on the line below. */
  friend?: ReactNode;
}) {
  const labels: Partial<Record<Show, string>> = { finished: "Read", reading: "Reading", next: "Want to read" };
  const shown = (["finished", "reading", "next"] as const).flatMap((show) => counts.find((c) => c.show === show) ?? []);
  return (
    <>
      <div className="flex flex-wrap items-center gap-x-5">
        <Face name={name} className="size-18 text-3xl sm:size-21 sm:text-4xl" />
        <div className="min-w-0 flex-1">
          {title ?? <h1 className="font-serif text-[32px] leading-tight font-semibold wrap-break-word">{name}</h1>}
        </div>
        {friend && <div className="ml-auto self-end">{friend}</div>}
      </div>
      {shown.length > 0 && (
        <dl className={`${friend ? "max-sm:mt-0 sm:mt-0" : "mt-7"} flex gap-10 border-y border-line py-4`}>
          {shown.map(({ show, count }) => (
            <div key={show}>
              <dt className="text-muted">{labels[show]}</dt>
              <dd className="font-serif text-[28px] leading-tight font-semibold">{count}</dd>
            </div>
          ))}
        </dl>
      )}
    </>
  );
}

export interface ShelfBook {
  key: string;
  title: string;
  author: string;
  color: Shade;
  /** A cover to show in place of a plain one. */
  cover?: ReactNode;
}

export function ProfileShelf({ show, books, empty }: { show: Show; books: ShelfBook[]; empty?: string }) {
  if (books.length === 0 && !empty) return null;
  return (
    <section className="mt-8">
      <h2 className="mb-3.5 font-serif text-xl font-semibold">{SHOW_NAMES[show]}</h2>
      {books.length === 0 ? (
        <p className="text-muted">{empty}</p>
      ) : (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(104px,1fr))] gap-5">
          {books.map(({ key, title, author, color, cover }) => (
            <li key={key} title={`${title}, by ${author}`}>
              {cover ?? (
                <PlainCover
                  title={title}
                  author={author}
                  color={color}
                  className="aspect-[2/3] w-full overflow-hidden rounded-md shadow-[0_14px_24px_-14px_rgb(0_0_0/0.45)]"
                />
              )}
              <span className="sr-only">
                {title}, by {author}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
