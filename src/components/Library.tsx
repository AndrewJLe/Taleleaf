"use client";

import { useLiveQuery } from "dexie-react-hooks";
import Link from "next/link";
import { type DragEvent, useEffect, useMemo, useRef, useState } from "react";
import { findBooks, sortBooks, type State, STATE_NAMES, stateOf, titleOf } from "@/lib/books";
import { db } from "@/lib/db";
import { BOOKS, byRank, fileBook, ranked } from "@/lib/folders";
import type { BookOrder } from "@/lib/settings";
import type { Book } from "@/lib/types";
import { type Spot, useCarry } from "@/lib/use-carry";
import { useWhere } from "@/lib/home-screen";
import { PICKABLE } from "@/lib/refusals";
import { showBackup } from "@/lib/show-backup";
import { useOpenBook } from "@/lib/use-open-book";
import { useNarrow } from "@/lib/use-narrow";
import { updateSettings, useSettings } from "@/lib/use-settings";
import { Backdrop, VillageBand } from "./Backdrop";
import { CarriedName } from "./CarriedName";
import { AddBooks, type AddStep } from "./library/AddBooks";
import { AddingBooks } from "./library/AddingBooks";
import { BookCard, CurrentCard } from "./library/BookCard";
import { ALL, FAVORITES, Shelves } from "./library/Shelves";
import { NextIcon } from "./icons";
import { Logo } from "./Logo";
import { useOnline } from "./Offline";
import { ProfileButton } from "./ProfileButton";
import { LooksMenu } from "./LooksMenu";
import { UndoNotice } from "./Notices";
import { SettingsMenu } from "./SettingsMenu";
import { SortMenu } from "./SortMenu";
import { Listener } from "./Listener";
import { Spring } from "./Spring";

const ORDER_NAMES: Record<BookOrder, string> = {
  recent: "Last read",
  title: "Title, A to Z",
  author: "Author, A to Z",
  mine: "Custom",
};
const STATES: (State | null)[] = [null, "reading", "next", "finished"];
/** The narrowest that a book with a summary beside it can be. */
const CARD = 390;
/** The zone for putting books in another order. */
const GRID = "grid";

export function Library() {
  const books = useLiveQuery(() => db.books.toArray());
  const files = useLiveQuery(async () => new Set(await db.texts.toCollection().primaryKeys()));
  const saved = useLiveQuery(() => db.folders.where("scope").equals(BOOKS).toArray());
  const folders = useMemo(() => (saved ?? []).sort(byRank), [saved]);
  const picker = useRef<HTMLInputElement>(null);
  /** The book whose file is being picked, if it came from another device. */
  const wanted = useRef<Book | null>(null);
  const { opening, busy, error, openFile, openFiles, openSample } = useOpenBook((refusal) => setAdd({ at: "sorry", refusal }));
  const [add, setAdd] = useState<AddStep | null>(null);
  const [dragging, setDragging] = useState(false);
  const online = useOnline();

  const { bookOrder, theme } = useSettings();
  const phone = useNarrow(768);
  const [place, setPlace] = useState(ALL);
  const [state, setState] = useState<State | null>(null);
  const [query, setQuery] = useState("");
  const folder = folders.find((f) => f.id === place);
  // A folder can be deleted on another device while it's open.
  const open = folder || place === FAVORITES ? place : ALL;

  function pick(book: Book | null = null) {
    wanted.current = book;
    if (!picker.current) return;
    // Only one file can be a certain book's.
    picker.current.multiple = !book;
    picker.current.click();
  }

  /** Whether files are being dragged in, rather than something on the page. */
  const hasFiles = (event: DragEvent) => event.dataTransfer.types.includes("Files");
  function onDrop(event: DragEvent) {
    if (!hasFiles(event)) return;
    event.preventDefault();
    setDragging(false);
    wanted.current = null;
    setAdd(null);
    openFiles([...event.dataTransfer.files]);
  }

  const all = books ?? [];
  const inside = (book: Book, id: string) =>
    id === ALL || (id === FAVORITES ? !!book.favorite : !!folders.find((f) => f.id === id)?.items.includes(book.id));
  const here = sortBooks(
    all.filter((b) => inside(b, open)),
    bookOrder,
    folder?.items,
  );
  const shown = findBooks(here, query).filter((b) => !state || stateOf(b) === state);
  const counts = new Map(
    [ALL, FAVORITES, ...folders.map((f) => f.id)].map((id) => [id, all.filter((b) => inside(b, id)).length]),
  );

  const [room, setRoom] = useState(1);
  const main = useRef<HTMLElement>(null);
  const finder = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = main.current;
    if (!el) return;
    const watcher = new ResizeObserver(() => setRoom(Math.max(1, Math.min(3, Math.floor(el.clientWidth / CARD)))));
    watcher.observe(el);
    return () => watcher.disconnect();
  }, []);
  // As many as fit side by side, the latest first. They stay whatever is looked for, as the search box is below them
  // and would move while it's being used.
  const current = sortBooks(all, "recent")
    .filter((b) => stateOf(b) === "reading")
    .slice(0, room);
  // Someone looking for something should find it in the results as well.
  const looking = open !== ALL || !!query.trim() || !!state;
  const rest = looking ? shown : shown.filter((b) => !current.includes(b));

  /** Keeps books in a new order. */
  async function arrange(ids: string[]) {
    if (folder) await db.folders.update(folder.id, { items: ids, changedAt: Date.now() });
    else await db.books.bulkUpdate(ranked(ids));
    updateSettings({ bookOrder: "mine" });
  }
  // Moving a book in any other order would replace an arrangement that's been made already.
  const movable = bookOrder === "mine" || !here.some((b) => b.rank !== undefined);

  function put(id: string, { zone, before }: Spot) {
    if (zone === FAVORITES) return void db.books.update(id, { favorite: true });
    if (zone !== GRID) return void fileBook(zone, id, true);
    const ids = here.map((b) => b.id).filter((other) => other !== id);
    // At the end of what's showing, which might not be the end of everything.
    const last = rest.filter((b) => b.id !== id).at(-1)?.id;
    const at = before ? ids.indexOf(before) : last ? ids.indexOf(last) + 1 : ids.length;
    void arrange([...ids.slice(0, at), id, ...ids.slice(at)]);
  }
  const { carried, hold } = useCarry(put);

  function shift(id: string, by: -1 | 1) {
    const next = rest[rest.findIndex((b) => b.id === id) + by];
    if (!next) return;
    const ids = here.map((b) => b.id).filter((other) => other !== id);
    ids.splice(ids.indexOf(next.id) + (by === 1 ? 1 : 0), 0, id);
    void arrange(ids);
  }

  function search(text: string) {
    // A phone's keyboard would cover the books that are found.
    if (phone && !query && text) finder.current?.scrollIntoView();
    setQuery(text);
  }

  const where = useWhere();

  const none = books !== undefined && rest.length === 0 && (looking || current.length === 0);

  const cardFor = (book: Book) => ({
    book,
    folders,
    hasFile: files?.has(book.id) ?? false,
    onAddFile: () => pick(book),
  });

  return (
    <div
      className={`relative isolate flex min-h-dvh flex-col bg-shell ${dragging ? "outline-4 -outline-offset-8 outline-leaf outline-dashed" : ""}`}
      onDragOver={(e) => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
      }}
      onDrop={onDrop}
    >
      <Backdrop column={1000} sheet={false} banded={phone} />
      <header className="flex items-center justify-between gap-3 border-b border-line bg-panel px-4 py-2.5 sm:px-7">
        <Link href="/" className="inline-flex min-h-11 items-center" aria-label="TaleLeaf home">
          <Logo />
        </Link>
        <div className="flex items-center gap-1 sm:gap-2">
          <ProfileButton />
          <LooksMenu />
          <SettingsMenu />
          {all.length > 0 && (
            <button className="btn-main max-sm:px-3.5" disabled={busy} onClick={() => setAdd({ at: "start" })}>
              {opening ? (
                "Opening…"
              ) : (
                <>
                  Add<span className="max-sm:sr-only">&nbsp;books</span>
                </>
              )}
            </button>
          )}
        </div>
      </header>
      <UndoNotice />

      <div className="mx-auto flex w-full max-w-[1240px] flex-1 flex-col md:px-6 md:py-6">
        <div data-spring-box className="flex-1 bg-panel px-4.5 pt-4 pb-14 md:rounded-xl md:border md:border-line md:px-7 md:pt-7 md:shadow-[0_18px_44px_-22px_rgb(10_30_20/0.45)]">
          {!online && (
            <p role="status" className="mb-6 rounded-xl bg-notice px-5 py-3">
              You’re offline. You can still read and take notes. Asking questions and new parts of the guide need a
              connection.
            </p>
          )}
          {error && (
            <p role="alert" className="mb-6 rounded-xl bg-notice px-5 py-4">
              {error}
            </p>
          )}

          <AddingBooks onSeeStores={() => setAdd({ at: "start" })} />

          {books && all.length === 0 && (
            <main className="mx-auto max-w-xl pt-[5vh] text-center">
              <Spring mood={busy ? "reading" : error ? "sorry" : "hello"} size={176} className="mx-auto mb-3" />
              <h1 className="font-serif text-4xl font-medium tracking-tight sm:text-5xl">Add your first book</h1>
              <p className="mt-4 text-lg text-muted">
                <span className="pointer-coarse:hidden">Drop EPUB files anywhere on this page, or choose them.</span>
                <span className="hidden pointer-coarse:inline">Choose one EPUB file, or several at once.</span> They stay on this device, and their text only goes
                to an AI if you connect one and use it.
              </p>
              <div className="mt-8 flex flex-wrap justify-center gap-3">
                <button className="btn-main px-6" disabled={busy} onClick={() => pick()}>
                  {busy ? "Opening…" : "Choose files"}
                </button>
                <button className="btn-plain px-6" disabled={busy} onClick={openSample}>
                  Try a sample book
                </button>
              </div>
              <button
                className="mx-auto mt-7 flex w-full max-w-md items-center justify-between gap-3 rounded-xl border border-line px-4 py-3.5 text-left hover:border-edge disabled:opacity-45"
                disabled={busy}
                onClick={() => setAdd({ at: "start" })}
              >
                <span>
                  <span className="block font-semibold">Books on Kindle, Kobo or elsewhere?</span>
                  <span className="block text-sm text-muted">See which ones can come over, and how.</span>
                </span>
                <NextIcon />
              </button>
              <button
                className="mt-2.5 min-h-11 px-3 font-semibold text-leaf hover:underline"
                disabled={busy}
                onClick={() => showBackup()}
              >
                Restore a backup
              </button>
              {where === "home-screen" && (
                <p className="mx-auto mt-2 max-w-md rounded-xl bg-notice px-5 py-3 text-left">
                  <b>Already have books in Safari?</b> They’re kept apart from this app. In Safari, open Settings on
                  TaleLeaf and make a backup, then restore it here.
                </p>
              )}
            </main>
          )}

          {/* Hidden until it's known which books can be opened, so that nothing is pushed down as they come in. */}
          <div
            className={
              all.length > 0 && files
                ? "gap-x-9 md:grid md:grid-cols-[216px_minmax(0,1fr)] md:grid-rows-[auto_1fr]"
                : "hidden"
            }
          >
          {current.length > 0 && (
            <section aria-label="Reading now" className="mb-7 md:col-start-2 md:mb-9">
              <h2 className="sr-only">Reading now</h2>
              <ul
                className="grid gap-5"
                style={{ gridTemplateColumns: `repeat(${current.length}, minmax(0, 1fr))` }}
              >
                {current.map((book) => (
                  <li
                    key={book.id}
                    {...hold(book.id)}
                    className={`min-w-0 select-none ${carried?.id === book.id ? "opacity-45" : ""}`}
                  >
                    <CurrentCard {...cardFor(book)} />
                  </li>
                ))}
              </ul>
            </section>
          )}
            <div className="md:col-start-1 md:row-span-2 md:row-start-1">
              <Shelves
                folders={folders}
                open={open}
                counts={counts}
                over={carried?.spot?.zone ?? null}
                onOpen={setPlace}
              />
            </div>
            <main ref={main} className="min-w-0 max-md:mt-5 md:col-start-2 md:row-start-2">
              <div className="flex flex-wrap items-end gap-x-3 gap-y-3">
                <h1 className="mr-auto truncate max-sm:basis-full font-serif text-[32px] leading-[1.35] font-semibold tracking-tight">
                  {folder?.name ?? (open === FAVORITES ? "Favorites" : "My Library")}
                </h1>
                <div ref={finder} className="-mt-3 w-72 scroll-mt-3 max-sm:w-auto max-sm:flex-1">
                  <Listener
                    roomy
                    mood={query.trim() ? (none ? "sorry" : "found") : "hello"}
                    says={query.trim() ? (none ? "No books match that" : "Here you go") : "What shall we read?"}
                    beat={query.length}
                    size={84}
                  >
                    <input
                      type="search"
                      aria-label="Find a book"
                      placeholder="Title or author"
                      value={query}
                      onChange={(e) => search(e.target.value)}
                      className="block min-h-11 w-full rounded-[10px] bg-transparent px-3.5 outline-none placeholder:text-muted placeholder:opacity-100"
                    />
                  </Listener>
                </div>
                <SortMenu
                  names={ORDER_NAMES}
                  order={bookOrder}
                  onChange={(bookOrder) => updateSettings({ bookOrder })}
                />
              </div>
              <div role="group" aria-label="Show" className="-ml-2 mt-3 mb-6 flex flex-wrap gap-1">
                {STATES.map((s) => (
                  <button
                    key={s ?? "all"}
                    aria-pressed={state === s}
                    onClick={() => setState(s)}
                    className="min-h-9.5 rounded-full px-3.5 font-semibold whitespace-nowrap text-muted hover:text-leaf aria-pressed:bg-note aria-pressed:text-leaf-strong max-sm:px-2.5 pointer-coarse:min-h-11"
                  >
                    {s ? STATE_NAMES[s] : "All"}
                  </button>
                ))}
              </div>

              {files && (
                <ul
                  data-zone={movable ? GRID : undefined}
                  data-grid
                  className="grid grid-cols-[repeat(auto-fill,minmax(140px,1fr))] gap-x-6 gap-y-8"
                >
                  {rest.map((book) => (
                    <li
                      key={book.id}
                      data-place={book.id}
                      {...hold(book.id)}
                      className={`relative min-w-0 select-none ${carried?.id === book.id ? "opacity-45" : ""} ${
                        carried?.spot?.zone === GRID && carried.spot.before === book.id
                          ? "before:absolute before:inset-y-0 before:-left-3.5 before:w-1 before:rounded-full before:bg-leaf"
                          : ""
                      }`}
                    >
                      <BookCard {...cardFor(book)} onShift={movable ? (by) => shift(book.id, by) : undefined} />
                    </li>
                  ))}
                </ul>
              )}
              {none && (
                <p className="max-w-md py-4 text-muted">
                  {query.trim() || state
                    ? "No books here match that."
                    : open === FAVORITES
                      ? "Nothing here yet. Press the heart on a book’s cover to add it."
                      : "Nothing here yet. Drag a book onto this folder, or open the menu beside any book."}
                </p>
              )}
            </main>
          </div>
        </div>
        <div className="relative isolate max-md:bg-panel">
          {/* The books cover the whole screen on a phone, so the village comes after them. */}
          {phone && theme === "village" && (
            <div className="relative h-[13.4vw]">
              <VillageBand />
            </div>
          )}
          <footer className="flex gap-6 px-4.5 py-2 text-muted md:px-7">
            <Link href="/" className="inline-flex min-h-11 items-center hover:text-ink hover:underline">
              About TaleLeaf
            </Link>
            <Link href="/privacy" className="inline-flex min-h-11 items-center hover:text-ink hover:underline">
              Privacy
            </Link>
          </footer>
        </div>
      </div>
      <AddBooks
        step={add}
        onStep={setAdd}
        onChoose={() => pick(add?.at === "sorry" ? wanted.current : null)}
      >
        <input
          ref={picker}
          type="file"
          accept={PICKABLE}
          aria-label="Choose EPUB files"
          className="hidden"
          onChange={(e) => {
            // Copied, as clearing the value empties the list.
            const files = [...(e.target.files ?? [])];
            e.target.value = "";
            if (files.length === 0) return;
            setAdd(null);
            if (wanted.current) openFile(files[0], wanted.current);
            else openFiles(files);
          }}
        />
      </AddBooks>
      {carried && <CarriedName carried={carried} name={titleOf(all.find((b) => b.id === carried.id)!)} />}
    </div>
  );
}
