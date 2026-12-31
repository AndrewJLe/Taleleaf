"use client";

import { askFirst } from "@/lib/ask-first";
import { useLiveQuery } from "dexie-react-hooks";
import { type ReactNode, useEffect, useRef, useState } from "react";
import {
  type Account,
  deleteAccount,
  resolveOther,
  signIn,
  signOut,
  signOutAndClear,
  startAccount,
  type SyncProblem,
  syncNow,
  unsent,
  useAccount,
} from "@/lib/account";
import { titleOf } from "@/lib/books";
import { db } from "@/lib/db";
import { tooBig } from "@/lib/sync";

const DIALOG = "account-settings";

/** Opens the account window from anywhere. It's on every page, in the layout. */
export function openAccount() {
  const dialog = document.getElementById(DIALOG) as HTMLDialogElement | null;
  if (dialog && !dialog.open) dialog.showModal();
}

const PROBLEMS: Record<SyncProblem, [short: string, long: string]> = {
  offline: ["Offline", "Can’t reach your account. Everything is saved here, and will sync when you’re back online."],
  "not-set-up": ["Can’t sync", "TaleLeaf’s database isn’t ready yet. Its tables haven’t been created."],
  full: ["Account full", "Your account is full. Delete some books you’ve finished with to make room."],
  failed: ["Can’t sync", "Syncing didn’t work. Everything is saved here, and TaleLeaf will keep trying."],
};

/** What's too long to be in the account, with some words to know each one by. */
const useTooLong = () =>
  useLiveQuery(async () =>
    Promise.all(
      (await tooBig(db)).map(async ({ key, kind, id }) => {
        const note = kind === "note" ? await db.notes.get(id) : undefined;
        const book = note && (await db.books.get(note.bookId));
        return { key, words: note && (note.text || note.quote).slice(0, 200), book: book && titleOf(book) };
      }),
    ),
  ) ?? [];

export function SyncStatus({ account }: { account: Account }) {
  const long = useTooLong().length;
  if (account.problem) return PROBLEMS[account.problem][0];
  if (long > 0 && !account.syncing) return `${long} too long to sync`;
  return account.syncing ? "Syncing…" : "Up to date";
}

const plainLink = "min-h-11 font-semibold hover:underline disabled:opacity-60";

export function AccountSettings() {
  const account = useAccount();
  const long = useTooLong();
  const dialog = useRef<HTMLDialogElement>(null);
  const [asking, setAsking] = useState<"clear" | "delete" | null>(null);
  const [busy, setBusy] = useState(false);
  const [waiting, setWaiting] = useState(0);
  const [failed, setFailed] = useState(false);

  useEffect(startAccount, []);
  // These need an answer before anything else can happen.
  const needed = account.status === "other" || account.signInFailed;
  useEffect(() => {
    if (needed) openAccount();
  }, [needed]);

  async function act(work: () => Promise<unknown>) {
    setBusy(true);
    setFailed(false);
    try {
      await work();
    } catch (error) {
      console.error(error);
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  function ask(what: typeof asking) {
    setAsking(what);
    setWaiting(0);
    setFailed(false);
  }

  async function clear() {
    // Try to send everything first. If that fails, say what would be lost.
    const left = waiting ? 0 : await unsent();
    if (left > 0) return setWaiting(left);
    await signOutAndClear();
    ask(null);
  }

  if (account.status === "off") return null;
  return (
    <dialog
      ref={dialog}
      id={DIALOG}
      aria-labelledby="account-title"
      onClose={() => ask(null)}
      onClick={(e) => {
        if (e.target === e.currentTarget) e.currentTarget.close();
      }}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[480px] max-w-[calc(100vw-2rem)] overflow-y-auto rounded-2xl bg-panel p-0 text-ink shadow-2xl backdrop:bg-black/50"
    >
      <div className="p-6">
        <div className="flex items-start justify-between gap-3">
          <h2 id="account-title" className="text-xl font-semibold">
            Account
          </h2>
          <button
            className="-mt-1.5 -mr-3 min-h-11 rounded-lg px-3 font-semibold text-leaf hover:underline"
            onClick={() => dialog.current?.close()}
          >
            {account.status === "in" ? "Done" : "Not now"}
          </button>
        </div>

        {(account.status === "out" || account.status === "loading") && (
          <>
            <p className="mt-1">Sign in to have your place, notes and guides on all your devices.</p>
            <p className="mt-3 text-muted">
              What you’ve done here so far is added to your account. Book files stay on each device, so you add the same
              file on each one. Your AI key isn’t synced either.
            </p>
            {account.signInFailed && (
              <p role="alert" className="mt-4 rounded-lg bg-notice px-4 py-3">
                Signing in didn’t work. Please try again.
              </p>
            )}
            <button
              className="btn-main mt-5"
              disabled={busy || account.status === "loading"}
              onClick={() => void act(signIn)}
            >
              Continue with Google
            </button>
            <p className="mt-4 text-sm text-muted">
              See{" "}
              <a href="/privacy" target="_blank" className="text-leaf underline">
                what’s stored and how to delete it
              </a>
              .
            </p>
          </>
        )}

        {account.status === "other" && (
          <>
            <p className="mt-1">
              You’re signed in as <b className="break-words">{account.email}</b>, but the books and notes in this
              browser belong to a different account.
            </p>
            <div className="mt-5 flex flex-col items-start gap-2">
              <button
                className="btn-main"
                disabled={busy}
                onClick={async () => {
                  const ok = await askFirst({
                    title: "Remove these books and notes?",
                    body: "They go from this browser. Anything the other account hasn’t synced yet is lost for good.",
                    yes: "Remove them",
                  });
                  if (ok) void act(() => resolveOther("clear"));
                }}
              >
                Remove them from this browser
              </button>
              <button className="btn-plain" disabled={busy} onClick={() => void act(() => resolveOther("add"))}>
                They’re mine, add them to this account
              </button>
              <button className={plainLink} disabled={busy} onClick={() => void act(signOut)}>
                Sign out
              </button>
            </div>
            <p className="mt-3 text-sm text-muted">
              Removing them doesn’t change the other account, but anything it hasn’t synced yet is lost.
            </p>
          </>
        )}

        {account.status === "in" && (
          <>
            <p className="mt-1 break-words">
              Signed in as <b>{account.email}</b>
            </p>
            <div role="status" className="mt-4 rounded-lg bg-notice px-4 py-2.5">
              {account.problem ? (
                <>
                  <p>{PROBLEMS[account.problem][1]}</p>
                  <button className={plainLink} disabled={account.syncing} onClick={() => void syncNow()}>
                    {account.syncing ? "Trying…" : "Try again"}
                  </button>
                </>
              ) : (
                <p>
                  <SyncStatus account={account} />
                  {!account.syncing && long.length === 0 && ". Your places, notes and guides are in your account."}
                </p>
              )}
            </div>
            {long.length > 0 && (
              <div className="mt-3 rounded-lg bg-notice px-4 py-2.5">
                <p>
                  {long.length === 1
                    ? "This is too long to sync, so it’s only in this browser. It will sync once you shorten it or split it up."
                    : "These are too long to sync, so they’re only in this browser. Each will sync once you shorten it or split it up."}
                </p>
                <ul className="mt-1.5 space-y-1">
                  {long.map(({ key, words, book }) => (
                    <li key={key}>
                      <span className="line-clamp-2 wrap-break-word">
                        {words ? `“${words}”` : "Something that isn’t a note"}
                      </span>
                      {book && <span className="text-sm text-muted">{book}</span>}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {asking === "clear" ? (
              <Confirm
                yes={waiting ? "Sign out and lose them" : "Sign out and clear"}
                busy={busy}
                onYes={() => void act(clear)}
                onNo={() => ask(null)}
              >
                {waiting > 0
                  ? `${waiting === 1 ? "1 change hasn’t" : `${waiting} changes haven’t`} reached your account yet, and would be lost.`
                  : "This removes your books, notes and AI key from this browser. Your places, notes and guides stay in your account, but you’ll need to add your book files again. A backup, in Settings, would keep those too."}
              </Confirm>
            ) : asking === "delete" ? (
              <Confirm
                yes="Delete my account"
                busy={busy}
                onYes={() => void act(async () => (await deleteAccount(), ask(null)))}
                onNo={() => ask(null)}
              >
                This deletes your account and everything in it for good. What’s in this browser stays here.
              </Confirm>
            ) : (
              <div className="mt-4 flex flex-col items-start">
                <button className={plainLink} disabled={busy} onClick={() => void act(signOut)}>
                  Sign out
                </button>
                <button className={plainLink} disabled={busy} onClick={() => ask("clear")}>
                  Sign out and clear this browser
                </button>
                <button className={`${plainLink} text-danger`} disabled={busy} onClick={() => ask("delete")}>
                  Delete account
                </button>
              </div>
            )}
          </>
        )}
        <div role="alert">
          {failed && (
            <p className="mt-4 rounded-lg bg-notice px-4 py-3">
              That didn’t work. Check your connection and try again.
            </p>
          )}
        </div>
      </div>
    </dialog>
  );
}

function Confirm(props: { children: ReactNode; yes: string; busy: boolean; onYes: () => void; onNo: () => void }) {
  return (
    <div className="mt-4">
      <p>{props.children}</p>
      <div className="mt-2 flex flex-wrap gap-x-5">
        <button className={`${plainLink} text-danger`} disabled={props.busy} onClick={props.onYes}>
          {props.yes}
        </button>
        <button autoFocus className={plainLink} disabled={props.busy} onClick={props.onNo}>
          Cancel
        </button>
      </div>
    </div>
  );
}
