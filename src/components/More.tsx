"use client";

import { type ReactNode, useLayoutEffect, useRef, useState } from "react";

/** A long list, with only its first few until they're all asked for. One more is never hidden behind a button. */
export function useSome<T>(list: T[], most: number, what?: string) {
  const [all, setAll] = useState(false);
  const long = list.length > most + 1;
  return {
    shown: all || !long ? list : list.slice(0, most),
    /** Whether some are hidden. */
    cut: long && !all,
    more: long && (
      <button
        type="button"
        aria-expanded={all}
        className="min-h-8 rounded-md px-2 text-sm font-semibold whitespace-nowrap text-leaf hover:underline pointer-coarse:min-h-9"
        onClick={() => setAll(!all)}
      >
        {all ? "Show less" : `Show all ${list.length}${what ? ` ${what}` : ""}`}
      </button>
    ),
  };
}

/** A list that's cut short in the same way, for where there are several and each needs its own button. */
export function Some<T>({
  list,
  most,
  what,
  children,
}: {
  list: T[];
  most: number;
  what?: string;
  children: (shown: T[]) => ReactNode;
}) {
  const { shown, more } = useSome(list, most, what);
  return (
    <>
      {children(shown)}
      {more && <div className="px-1.5 pt-0.5 pb-1">{more}</div>}
    </>
  );
}

/** Words of any length. Past ten lines the rest waits for a click. */
export function LongText({ children, className = "" }: { children: string; className?: string }) {
  const words = useRef<HTMLParagraphElement>(null);
  const [long, setLong] = useState(false);
  const [all, setAll] = useState(false);
  useLayoutEffect(() => {
    const el = words.current!;
    const look = () => setLong((was) => (all ? was : el.scrollHeight > el.clientHeight + 4));
    look();
    const watcher = new ResizeObserver(look);
    watcher.observe(el);
    return () => watcher.disconnect();
  }, [children, all]);
  return (
    <>
      <p
        ref={words}
        className={`whitespace-pre-wrap wrap-break-word ${all ? "" : "line-clamp-10 print:line-clamp-none"} ${className}`}
      >
        {children}
      </p>
      {long && (
        <button
          className="min-h-8 font-sans text-[15px] font-semibold text-leaf hover:underline print:hidden"
          onClick={() => setAll(!all)}
        >
          {all ? "Show less" : "Show more"}
        </button>
      )}
    </>
  );
}
