"use client";

import { type Adding, endAdding, useAdding } from "@/lib/add-books";
import { CrossIcon } from "../icons";

const books = (n: number) => `${n} ${n === 1 ? "book" : "books"}`;

function outcome({ added, here, total }: Adding): string {
  if (here === total) return "Those books were in your library already.";
  const parts = [
    added > 0 ? `Added ${books(added)} to your library.` : here === 0 && "None of those could be added.",
    here > 0 && `${books(here)} ${here === 1 ? "was" : "were"} there already.`,
  ];
  return parts.filter(Boolean).join(" ");
}

/** How adding several books is going, and then how it went. */
export function AddingBooks({ onSeeStores }: { onSeeStores: () => void }) {
  const adding = useAdding();
  const { now, done, total, failed } = adding ?? { now: null, done: 0, total: 0, failed: [] };
  return (
    <>
      {/* Here from the start, as some screen readers only read out changes to something that was there before. */}
      <p role="status" className="sr-only">
        {adding &&
          (now
            ? `Adding ${books(total)}`
            : outcome(adding) + (failed.length > 0 ? ` ${books(failed.length)} couldn’t be added.` : ""))}
      </p>
      {adding && (
        <section aria-label="Adding books" className="mb-6 rounded-xl bg-notice px-5 py-4">
          {now ? (
            <>
              <p className="font-semibold">
                Adding {Math.min(done + 1, total)} of {total}
              </p>
              <p className="truncate text-muted">{now}</p>
              <div
                role="progressbar"
                aria-label="Books added"
                aria-valuemax={total}
                aria-valuenow={done}
                className="mt-3 h-1.5 overflow-hidden rounded-full bg-line"
              >
                <div className="h-full rounded-full bg-leaf" style={{ width: `${(done / total) * 100}%` }} />
              </div>
              <p className="mt-2 text-sm text-muted">Keep TaleLeaf open until it’s finished.</p>
            </>
          ) : (
            <>
              <div className="-my-2 -mr-3 flex items-center gap-2">
                <p className="min-w-0 flex-1 font-semibold">{outcome(adding)}</p>
                <button
                  aria-label="Dismiss"
                  title="Dismiss"
                  className="grid size-11 shrink-0 place-items-center rounded-lg text-muted hover:bg-shell hover:text-ink"
                  onClick={endAdding}
                >
                  <CrossIcon />
                </button>
              </div>
              {failed.length > 0 && (
                <div className="mt-3 border-t border-line pt-3">
                  <h2 className="font-semibold">Couldn’t add {books(failed.length)}</h2>
                  <ul
                    tabIndex={0}
                    aria-label="Books that couldn’t be added"
                    className="mt-2 max-h-64 space-y-2.5 overflow-y-auto"
                  >
                    {failed.map(({ name, why }, i) => (
                      <li key={i}>
                        <p className="wrap-anywhere">{name}</p>
                        <p className="text-muted">{why}</p>
                      </li>
                    ))}
                  </ul>
                  {failed.some((f) => f.refused) && (
                    <button className="btn-plain mt-3" onClick={onSeeStores}>
                      See which books work
                    </button>
                  )}
                </div>
              )}
            </>
          )}
        </section>
      )}
    </>
  );
}
