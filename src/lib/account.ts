"use client";

import { createClient, type Session } from "@supabase/supabase-js";
import { liveQuery } from "dexie";
import { useSyncExternalStore } from "react";
import { setConnection } from "./ai/connection";
import { alone } from "./browser";
import { db } from "./db";
import { KINDS, type Remote, type Row, scan, sync } from "./sync";

/** Signing in, and keeping this browser in step with the account. sync.ts does the actual syncing. */

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
// Next also builds pages on the server, where nobody is signed in.
const supabase =
  url && key && typeof window !== "undefined" ? createClient(url, key, { auth: { flowType: "pkce" } }) : null;

export type SyncProblem = "offline" | "not-set-up" | "full" | "failed";

export interface Account {
  /** "off" when this copy of TaleLeaf has no accounts. "other" when the books here belong to someone else's account. */
  status: "off" | "loading" | "out" | "in" | "other";
  email: string | null;
  syncing: boolean;
  problem: SyncProblem | null;
  /** Whether the last try at signing in didn't work. */
  signInFailed: boolean;
}

const OFF: Account = { status: "off", email: null, syncing: false, problem: null, signInFailed: false };
const LOADING: Account = { ...OFF, status: "loading" };
let account: Account = url && key ? LOADING : OFF;
const listeners = new Set<() => void>();
let userId: string | null = null;

function update(change: Partial<Account>) {
  account = { ...account, ...change };
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export function useAccount(): Account {
  return useSyncExternalStore(
    subscribe,
    () => account,
    () => (url && key ? LOADING : OFF),
  );
}

let started = false;

/** Called once the app is on screen. */
export function startAccount() {
  if (!supabase || started) return;
  started = true;
  const failed = new URLSearchParams(location.search).has("error");
  // Supabase asks for nothing slow to happen inside this callback.
  supabase.auth.onAuthStateChange((_, session) => void setTimeout(() => void onSession(session)));
  void supabase.auth.initialize().then(({ error }) => {
    if (!error && !failed) return;
    console.error("Signing in didn’t work", error);
    update({ signInFailed: true });
    const clean = new URL(location.href);
    for (const name of ["error", "error_code", "error_description", "code"]) clean.searchParams.delete(name);
    clean.hash = "";
    history.replaceState(history.state, "", clean);
  });

  // Changes are noticed as they happen, even offline or signed out, so that each gets the right time.
  for (const kind of KINDS) {
    const table = { book: db.books, note: db.notes, guide: db.guide }[kind];
    liveQuery<unknown>(() => (kind === "guide" ? table.toCollection().primaryKeys() : table.toArray())).subscribe({
      next: () => void noticed(kind).catch((e) => console.error("Could not check for changes", e)),
      error: (e) => console.error("Could not watch for changes", e),
    });
  }
  window.addEventListener("online", () => void syncNow());
  document.addEventListener("visibilitychange", () => void syncNow());
  setInterval(() => document.visibilityState === "visible" && void syncNow(), 60_000);
}

async function noticed(kind: (typeof KINDS)[number]) {
  if (!(await owner())) return;
  await scan(db, [kind]);
  if ((await db.synced.where("dirty").equals(1).count()) > 0) soon();
}

let timer: ReturnType<typeof setTimeout> | undefined;
/** Waits a moment, so that turning ten pages sends one change. */
function soon() {
  clearTimeout(timer);
  timer = setTimeout(() => void syncNow(), 3000);
}

/** Whose account this browser's books are synced with. It stays after signing out. */
const owner = async () => (await db.meta.get("owner"))?.value ?? null;

async function onSession(session: Session | null) {
  const next = session?.user.id ?? null;
  if (next === userId && account.status !== "loading") return;
  userId = next;
  const email = session?.user.email ?? null;
  if (!next) return update({ status: "out", email: null, problem: null });
  const before = await owner();
  if (userId !== next) return;
  if (before !== null && before !== next) return update({ status: "other", email });
  if (before === null) await join(next);
  update({ status: "in", email, signInFailed: false });
  await syncNow();
}

/** Starts syncing what's in this browser with an account. */
async function join(id: string) {
  await db.transaction("rw", db.synced, db.meta, async () => {
    await db.synced.clear();
    await db.meta.clear();
    await db.meta.put({ key: "owner", value: id });
  });
}

let running: Promise<void> | null = null;
let syncedAt = 0;

export function syncNow(): Promise<void> {
  if (account.status !== "in") return Promise.resolve();
  running ??= run().finally(() => {
    running = null;
  });
  return running;
}

/** One tab at a time, so that two don't send the same things. */
const syncAlone = <T>(work: () => Promise<T>) => alone("sync", work);

async function run() {
  const id = userId;
  if (!id) return;
  update({ syncing: true });
  try {
    await syncAlone(async () => {
      // Another tab may have signed out or changed account.
      if ((await owner()) === id) await sync(db, remote(id));
    });
    syncedAt = Date.now();
    update({ syncing: false, problem: null });
  } catch (error) {
    const problem = problemOf(error);
    if (problem !== "offline") console.error("Syncing didn’t work", error);
    update({ syncing: false, problem });
  }
}

/** Gets anything new before a book opens, but never keeps a reader waiting long. */
export async function catchUp(): Promise<void> {
  startAccount();
  if (account.status === "off" || account.status === "out" || Date.now() - syncedAt < 5000) return;
  const ready = new Promise<void>((done) => {
    const check = () => {
      if (account.status === "loading") return;
      stop();
      void syncNow().then(done);
    };
    const stop = subscribe(check);
    check();
  });
  await Promise.race([ready, new Promise((done) => setTimeout(done, 3000))]);
}

/** Every request names the account it's for, so nothing can end up in another one if someone else signs in meanwhile. */
function remote(id: string): Remote {
  return {
    async pull(after) {
      const { data } = await supabase!
        .from("items")
        .select("kind, id, data, changed_at, seq")
        .eq("user_id", id)
        .gt("seq", after)
        .order("seq")
        .limit(200)
        // Syncing already tries again by itself.
        .retry(false)
        .throwOnError();
      return data as Row[];
    },
    async push(rows) {
      if (rows.length === 0) return;
      await supabase!
        .from("items")
        .upsert(
          rows.map((row) => ({ ...row, user_id: id })),
          { onConflict: "user_id,kind,id" },
        )
        .throwOnError();
    },
  };
}

function problemOf(error: unknown): SyncProblem {
  const { code, message = "" } = error as { code?: string; message?: string };
  if (!navigator.onLine || /fetch|network|load failed/i.test(message)) return "offline";
  if (code === "PGRST205" || code === "42P01") return "not-set-up";
  if (/reached its limit/.test(message)) return "full";
  return "failed";
}

export async function signIn(): Promise<void> {
  update({ signInFailed: false });
  const { error } = await supabase!.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: location.origin + (location.pathname === "/" ? "/library" : location.pathname),
      queryParams: { prompt: "select_account" },
    },
  });
  if (error) update({ signInFailed: true });
}

/** Signs out here only. What's in this browser stays. */
export async function signOut(): Promise<void> {
  await syncNow();
  await supabase!.auth.signOut({ scope: "local" });
}

/** How many changes haven't reached the account, after trying to send them. */
export async function unsent(): Promise<number> {
  await syncNow();
  return db.synced.where("dirty").equals(1).count();
}

/** Signs out and removes books, notes and the AI key from this browser. */
export async function signOutAndClear(): Promise<void> {
  await supabase!.auth.signOut({ scope: "local" });
  await clearBrowser();
  setConnection(null);
}

/** Empties everything at once. Done bit by bit, it would look as if the reader were deleting their books. */
const clearBrowser = () =>
  syncAlone(() => db.transaction("rw", db.tables, () => Promise.all(db.tables.map((table) => table.clear()))));

/** When the books here came from another account: adds them to this one, or removes them from this browser. */
export async function resolveOther(choice: "add" | "clear"): Promise<void> {
  const id = userId;
  if (!id) return;
  if (choice === "clear") await clearBrowser();
  await syncAlone(() => join(id));
  update({ status: "in" });
  await syncNow();
}

/** Deletes the account and everything in it. What's in this browser stays. */
export async function deleteAccount(): Promise<void> {
  await syncAlone(async () => {
    await supabase!.rpc("delete_account").throwOnError();
    await db.transaction("rw", db.synced, db.meta, async () => {
      await db.synced.clear();
      await db.meta.clear();
    });
  });
  await supabase!.auth.signOut({ scope: "local" });
}
