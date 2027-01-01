"use client";

import { type ReactNode, useEffect, useRef } from "react";
import type { Refusal } from "@/lib/refusals";
import { NextIcon, PreviousIcon } from "../icons";
import { RANK, Spring } from "../Spring";

interface Store {
  name: string;
  /** Which of its books can come over, in a few words. */
  which: string;
  title: string;
  about: string;
  /** What to do before choosing the file. */
  steps: [title: string, text: string][];
  note?: ReactNode;
  site?: [label: string, address: string];
}

const TICKET = "If the file ends in .acsm, the book is locked.";

/** Where readers have books, and how to get the ones that aren't copy-protected. From each store's own help pages. */
export const STORES: Store[] = [
  {
    name: "Kindle",
    which: "Some of the books you’ve bought",
    title: "Bring books from Kindle",
    about:
      "Kindle books sold without copy protection can come over, if you bought them. Most are locked, and only open in Kindle.",
    steps: [
      ["Check the book", "Its page on Amazon says it’s sold “without Digital Rights Management”."],
      [
        "Download the EPUB",
        "On Amazon, open Manage Your Content and Devices and find the book. Some older books don’t offer a download yet.",
      ],
    ],
    note: "Borrowed books, such as Kindle Unlimited, can’t be downloaded.",
    site: ["Open Amazon", "https://www.amazon.com/hz/mycd/myx"],
  },
  {
    name: "Kobo",
    which: "Books sold without a lock",
    title: "Bring books from Kobo",
    about: "Kobo books sold without copy protection can come over. Most are locked.",
    steps: [
      ["Find the book", "On kobo.com, open My Account, then My Books."],
      ["Download it", "Open the menu beside the book, choose Download, then Download file."],
    ],
    note: TICKET,
    site: ["Open Kobo", "https://www.kobo.com"],
  },
  {
    name: "Google Play Books",
    which: "Books you’re allowed to export",
    title: "Bring books from Google Play",
    about: "Books come over if their publisher allows it and they aren’t locked. Rented books can’t.",
    steps: [
      ["Find the book", "On play.google.com, open your profile, then Library & devices, then Books."],
      ["Export it", "Press More beside the book, then Export, then Download EPUB."],
    ],
    note: TICKET,
    site: ["Open Google Play", "https://play.google.com/store/books"],
  },
  {
    name: "Apple Books",
    which: "Only files you added yourself",
    title: "Bring books from Apple Books",
    about: "Books bought from Apple only open in Apple Books, so they can’t come over.",
    steps: [],
    note: (
      <>
        <b>Added an EPUB to Apple Books yourself?</b> Add the same file here. Look for it in the Files app, or wherever
        you first got it.
      </>
    ),
  },
  {
    name: "Library loans",
    which: "Only the ones marked Open EPUB",
    title: "Bring library loans",
    about: "Most loans only open in Libby or Kindle. A few are offered as Open EPUB, and those can come over.",
    steps: [
      ["Look for Open EPUB", "It’s listed with the book’s formats on your library’s OverDrive website."],
      ["Borrow and download it", "Choose Open EPUB, not Adobe EPUB."],
    ],
  },
  {
    name: "Free classics",
    which: "All of them",
    title: "Get free classics",
    about:
      "Already have a classic on Kindle? You can probably get a free copy that opens here. Standard Ebooks and Project Gutenberg have thousands.",
    steps: [
      ["Find the book", "Search for it on either site."],
      ["Download the EPUB", "On Standard Ebooks, pick Compatible EPUB."],
    ],
    site: ["Open Standard Ebooks", "https://standardebooks.org/ebooks"],
  },
];

export type AddStep = { at: "start" } | { at: "store"; store: Store } | { at: "sorry"; refusal: Refusal };

const TITLE = "text-xl font-semibold outline-none";
const LINK = "min-h-11 rounded-lg px-3 font-semibold text-leaf hover:underline";

interface Props {
  /** What it's showing, or null while it's closed. */
  step: AddStep | null;
  onStep: (step: AddStep | null) => void;
  onChoose: () => void;
  /** The file picker. It's in here because nothing outside an open dialog can be used. */
  children: ReactNode;
}

/** Choosing books to add, with help for those that are somewhere else, and for files that can't be opened. */
export function AddBooks({ step, onStep, onChoose, children }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (!step) return el.close();
    if (!el.open) el.showModal();
    // What was pressed to get here has gone, and the title says where this is.
    el.scrollTop = 0;
    title.current?.focus();
  }, [step]);

  const done = (
    <button className={`-mt-1.5 -mr-3 ${LINK}`} onClick={() => onStep(null)}>
      Done
    </button>
  );
  const choose = (label = "Choose files") => (
    <button className="btn-main" onClick={onChoose}>
      {label}
    </button>
  );
  const heading = (text: string, className = "") => (
    <h2 ref={title} id="add-books-title" tabIndex={-1} className={`${TITLE} ${className}`}>
      {text}
    </h2>
  );

  return (
    <dialog
      ref={dialog}
      aria-labelledby="add-books-title"
      // By then it may have opened again, to say what's wrong with the file that was chosen.
      onClose={(e) => {
        if (!e.currentTarget.open) onStep(null);
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onStep(null);
      }}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[480px] max-w-[calc(100vw-2rem)] overflow-y-auto rounded-2xl bg-panel p-0 text-ink shadow-2xl backdrop:bg-black/50"
    >
      {children}
      {step?.at === "start" && (
        <div className="p-6 pb-3">
          <div className="flex items-start justify-between gap-3">
            {heading("Add books")}
            {done}
          </div>
          <p className="mt-1">
            <span className="pointer-coarse:hidden">Drop EPUB files anywhere on this page, or choose them.</span>
            <span className="hidden pointer-coarse:inline">Choose one EPUB file, or several at once.</span> They stay on
            this device.
          </p>
          <div className="mt-3.5">{choose()}</div>
          <h3 className="mt-6 font-semibold">Where are your books now?</h3>
          <p className="text-sm text-muted">See which ones can come over, and how.</p>
          <ul className="mt-3 divide-y divide-line border-t border-line">
            {STORES.map((store) => (
              <li key={store.name}>
                <button
                  className="group flex min-h-15 w-full items-center justify-between gap-3 py-2 text-left"
                  onClick={() => onStep({ at: "store", store })}
                >
                  <span>
                    <span className="block leading-snug font-semibold group-hover:text-leaf">{store.name}</span>
                    <span className="block text-sm text-muted">{store.which}</span>
                  </span>
                  <span className="text-muted">
                    <NextIcon />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {step?.at === "store" && (
        <div className="p-6">
          <div className="flex items-start justify-between gap-3">
            <button
              className={`-mt-1.5 -ml-2 flex items-center gap-1 ${LINK} pl-0.5`}
              onClick={() => onStep({ at: "start" })}
            >
              <PreviousIcon />
              All stores
            </button>
            {done}
          </div>
          {heading(step.store.title)}
          <p className="mt-1">{step.store.about}</p>
          {step.store.steps.length > 0 && (
            <ol className="mt-4.5 space-y-3.5">
              {step.store.steps.map(([name, text], i) => (
                <Step key={name} n={i + 1} title={name}>
                  {text}
                </Step>
              ))}
              <Step n={step.store.steps.length + 1} title="Add it here">
                <span className="pointer-coarse:hidden">
                  Drop the file anywhere on this page, or press Choose files.
                </span>
                <span className="hidden pointer-coarse:inline">
                  Press Choose files. On an iPhone, look in Downloads.
                </span>
              </Step>
            </ol>
          )}
          {step.store.note && <p className="mt-4.5 rounded-lg bg-notice px-4 py-3">{step.store.note}</p>}
          <div className="mt-5 flex flex-wrap gap-2">
            {step.store.site && (
              <a className="btn-plain" href={step.store.site[1]} target="_blank" rel="noreferrer">
                {step.store.site[0]}
              </a>
            )}
            {choose()}
          </div>
        </div>
      )}
      {step?.at === "sorry" && (
        <div className="p-6">
          <div className="relative -mt-2 mb-1 min-h-9">
            <Spring mood="sorry" rank={RANK.needed} size={112} className="mx-auto" />
            <div className="absolute top-2 right-0">{done}</div>
          </div>
          <Sorry {...step.refusal} heading={heading} />
          <div className="mt-5 flex flex-wrap gap-2">
            {choose("Choose another file")}
            <button className="btn-plain" onClick={() => onStep({ at: "start" })}>
              See which books work
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}

const Step = ({ n, title, children }: { n: number; title: string; children: ReactNode }) => (
  <li className="flex gap-3">
    <span
      aria-hidden
      className="grid size-7 shrink-0 place-items-center rounded-full bg-note font-semibold text-leaf-strong"
    >
      {n}
    </span>
    <div className="min-w-0">
      <h3 className="font-semibold">{title}</h3>
      <p>{children}</p>
    </div>
  </li>
);

function Sorry({ kind, name, heading }: Refusal & { heading: (text: string) => ReactNode }) {
  const called = <b className="wrap-anywhere">{name || "This book"}</b>;
  const [title, ...text]: [string, ...ReactNode[]] =
    kind === "locked"
      ? [
          "This book is locked",
          <>
            {called} has copy protection from the store it came from, so it only opens in that store’s apps. TaleLeaf
            can’t unlock it.
          </>,
          "Your other books are fine. Some stores sell books without a lock, and many classics are free.",
        ]
      : kind === "ticket"
        ? [
            "This isn’t the book yet",
            <>{called} is a ticket that another app, Adobe Digital Editions, swaps for the book.</>,
            "Stores mostly use tickets for books with copy protection, so the book itself probably won’t open here either.",
          ]
        : kind === "kindle"
          ? [
              "This is a Kindle file",
              <>{called} only opens in Kindle. TaleLeaf opens EPUB files.</>,
              "If the book was sold without copy protection, you may be able to download it from Amazon as an EPUB.",
            ]
          : kind === "pdf"
            ? [
                "TaleLeaf can’t open PDFs yet",
                <>{called} is a PDF. If you can get the book as an EPUB, choose that instead.</>,
              ]
            : ["This isn’t an EPUB", <>TaleLeaf opens EPUB files, and {called} is something else.</>];
  return (
    <>
      {heading(title)}
      {text.map((paragraph, i) => (
        <p key={i} className="mt-2.5">
          {paragraph}
        </p>
      ))}
    </>
  );
}
