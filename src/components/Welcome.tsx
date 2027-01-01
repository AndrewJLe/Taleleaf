"use client";

import { useLiveQuery } from "dexie-react-hooks";
import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import { signIn, useAccount } from "@/lib/account";
import { db } from "@/lib/db";
import { useOpenBook } from "@/lib/use-open-book";
import { openAccount } from "./AccountSettings";
import { AskDemo } from "./demos/AskDemo";
import { NotesDemo } from "./demos/NotesDemo";
import { TidyDemo } from "./demos/TidyDemo";
import { GuideDemo } from "./GuideDemo";
import { Leaves } from "./Leaves";
import { Logo } from "./Logo";
import { ModePicker } from "./ModePicker";
import { SpringTalk } from "./Spring";
import { BookTour } from "./tour/BookTour";
import "./welcome.css";

/** The book someone was last reading here, if its file is here too. */
async function lastBook() {
  const files = new Set(await db.texts.toCollection().primaryKeys());
  const read = (await db.books.toArray()).filter((b) => b.lastReadAt !== null && files.has(b.id));
  return read.sort((a, b) => b.lastReadAt! - a.lastReadAt!)[0] ?? null;
}

const big = "min-h-13.5 rounded-xl px-6.5 text-lg";

const HEADLINE = ["Reads along with you.", "Never ahead."];

/** Something TaleLeaf does, beside a scene of it being done. */
function Feature({
  title,
  demo,
  flip = false,
  children,
}: {
  title: string;
  demo: ReactNode;
  flip?: boolean;
  children: ReactNode;
}) {
  return (
    <section
      className={`grid items-center gap-x-14 gap-y-7 ${flip ? "lg:grid-cols-[1.65fr_1fr]" : "lg:grid-cols-[1fr_1.65fr]"}`}
    >
      <div className={flip ? "lg:order-last" : ""}>
        <h2 className="font-display text-3xl font-medium tracking-tight text-balance sm:text-4xl">{title}</h2>
        <p className="mt-3 max-w-md text-lg text-muted text-pretty">{children}</p>
      </div>
      {demo}
    </section>
  );
}

/** The front page. */
export function Welcome() {
  const account = useAccount();
  const { busy: opening, error, openSample } = useOpenBook();
  const reading = useLiveQuery(lastBook);

  return (
    <div className="welcome bg-(--welcome) text-ink">
      <div className="relative isolate">
        <Leaves column={850} always />
        <header className="mx-auto flex max-w-[82rem] flex-wrap items-center justify-between gap-x-2 px-5 pt-4 sm:flex-nowrap sm:gap-x-3 sm:px-14 sm:pt-5">
          <Logo large />
          <nav className="flex items-center gap-1 max-sm:order-last max-sm:-ml-3 max-sm:w-full sm:ml-auto">
            <Link href="/library" className="btn-quiet">
              Library
            </Link>
            {account.status !== "off" && account.status !== "in" && (
              <button className="btn-quiet" onClick={openAccount}>
                Sign in
              </button>
            )}
          </nav>
          <ModePicker />
        </header>

        <main className="px-5 pt-9 text-center sm:pt-13">
          <h1 className="font-display text-[clamp(1.6rem,8.3vw,4.875rem)] leading-[1.03] font-medium tracking-[-0.035em]">
            {HEADLINE.map((line, i) => (
              <span key={line} className="block">
                {line.split(" ").map((word, j) => (
                  <Fragment key={word}>
                    {/* Comes in a word at a time, as the book below does. */}
                    <span className="welcome-word" style={{ animationDelay: `${150 + (i * 4 + j) * 130 + i * 260}ms` }}>
                      {word}
                    </span>{" "}
                  </Fragment>
                ))}
              </span>
            ))}
          </h1>
          <p className="mx-auto mt-5 max-w-[35rem] text-lg text-pretty text-muted sm:text-xl">
            TaleLeaf is a reader for your own books. Its guide remembers who everyone is, and never tells you what
            happens next.
          </p>
          <div className="mt-7 flex flex-wrap items-center justify-center gap-x-7 gap-y-2">
            {reading ? (
              <Link href={`/read/${reading.id}`} className={`btn-main ${big}`}>
                Continue reading
              </Link>
            ) : (
              <button className={`btn-main ${big}`} disabled={opening} onClick={openSample}>
                {opening ? "Opening…" : "Try a sample book"}
              </button>
            )}
            <Link
              href="/library"
              className="inline-flex min-h-12 items-center text-[17px] font-semibold underline underline-offset-5 hover:text-leaf"
            >
              {reading ? "Go to your library" : "Use my own book"}
            </Link>
          </div>
          {!reading && <p className="mt-3 text-[15px] text-muted">The sample is free, with no sign-up.</p>}
          {error && (
            <p role="alert" className="mx-auto mt-5 max-w-xl rounded-xl bg-notice px-5 py-4">
              {error}
            </p>
          )}
        </main>

        <div className="welcome-spring">
          <SpringTalk mood="hello" says="Hi, I’m Spring! Let’s read together." size={112} />
        </div>
        <BookTour opening={opening} onKeepReading={openSample} />

        <a
          href="#how"
          className="mx-auto mt-6 flex min-h-11 w-max items-center gap-2 font-semibold text-leaf hover:underline"
        >
          See how it works
          <svg width="13" height="9" viewBox="0 0 12 8" fill="none" aria-hidden>
            <path d="M1 1.5l5 5 5-5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        </a>
      </div>

      <div className="mx-auto max-w-[70rem] px-5 pt-14 sm:px-8 sm:pt-20">
        <div id="how" className="scroll-mt-10">
          <GuideDemo />
        </div>
        <div className="space-y-20 pt-20 pb-20 sm:space-y-28 sm:pt-28 sm:pb-28">
          <Feature title="Ask about anything so far" demo={<AskDemo />}>
            Answers come from the pages behind you, with the passage to prove it.
          </Feature>
          <Feature title="Keep notes on the page" demo={<NotesDemo />} flip>
            Highlight a line, write down a hunch, and go straight back to it later.
          </Feature>
          <Feature title="Tidy up when they pile up" demo={<TidyDemo />}>
            TaleLeaf finds notes that belong together and offers to combine them. Nothing changes unless you say so.
          </Feature>
        </div>

        {(account.status === "out" || account.status === "loading") && (
          <section className="flex flex-wrap items-center justify-between gap-x-10 gap-y-5 border-t border-line py-9">
            <p className="max-w-[37rem] text-lg">
              Reading on more than one device? A free account keeps your place, notes and guides together.
            </p>
            <button
              className="btn-plain min-h-12 rounded-xl px-6"
              disabled={account.status === "loading"}
              onClick={() => void signIn()}
            >
              Continue with Google
            </button>
          </section>
        )}

        <footer className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 border-t border-line py-5 text-muted">
          <p>
            Your books stay on your device. The sample book is ready to try. For your own, the guide and Ask need an AI
            key, which can be free.
          </p>
          <Link href="/privacy" className="inline-flex min-h-11 items-center hover:text-ink hover:underline">
            Privacy
          </Link>
        </footer>
      </div>
    </div>
  );
}
