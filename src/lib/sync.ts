import type { TaleLeafDB } from "./db";
import { rivals } from "./chain";
import { canonical, fingerprint } from "./hash";
import { mergeBooks } from "./merge-book";
import type {
  Book,
  Bookmark,
  Folder,
  Guess,
  GuidePart,
  Headline,
  HighlightTheme,
  Note,
  NoteTag,
  Profile,
  Tag,
  Word,
} from "./types";

/**
 * Keeps books' details and places, notes, guides, and whatever else the reader has made or arranged, the same on
 * every device.
 *
 * Nothing else in the app has to know about it. A scan compares what's on this
 * device with a fingerprint of what was last synced, which shows what has been
 * added, changed or deleted. Changes are noted with the time they were found, even
 * offline, and if two devices changed the same thing, the later change wins. A book holds several
 * things that change by themselves, such as its place and whether it's a favorite, so those are
 * put together one by one. See merge-book.ts.
 */

export const KINDS = [
  "book",
  "note",
  "guide",
  "bookmark",
  "word",
  "tag",
  "theme",
  "folder",
  "headline",
  "profile",
  "label",
  "guess",
] as const;
export type Kind = (typeof KINDS)[number];
type Item = Book | Note | GuidePart | Bookmark | Word | Tag | HighlightTheme | Folder | Headline | Profile | NoteTag | Guess;

export interface Row {
  kind: Kind;
  id: string;
  /** Null once deleted. */
  data: Item | null;
  changed_at: number;
  seq: number;
}

/** A change to send. */
export interface Sent extends Omit<Row, "seq"> {
  /**
   * Only for books: the number of the account's copy that this was made from, or null if none is known. Another
   * device may have sent its own change since, and writing over that would lose it.
   */
  seen?: number | null;
}

/** The account's copy. */
export interface Remote {
  /** Changes after a number, in order. An empty list means there are no more. */
  pull(after: number): Promise<Row[]>;
  /** The account's copies of these books. */
  books(ids: string[]): Promise<Row[]>;
  /** Says which rows it took. It turns down any that it has a later change to, or that `seen` is out of date for. */
  push(rows: Sent[]): Promise<Pick<Row, "kind" | "id" | "seq">[]>;
}

/** What this device knows about one synced thing. */
export interface SyncState {
  key: string;
  kind: Kind;
  id: string;
  /** Empty once deleted. */
  hash: string;
  changedAt: number;
  /** 1 while this device has a change to send, or 2 if that can't be sent because it's too big. */
  dirty: 0 | 1 | 2;
  /**
   * Only for books: the last copy that both this device and the account had, to tell what has changed since.
   * Null if there's none, and missing if an older version of the app wrote this.
   */
  base?: Book | null;
  /** Only for books: the number of the account's copy that `base` came from, if it's known. */
  seen?: number;
}

const keyOf = (kind: Kind, id: string) => `${kind}:${id}`;
/** A part of a guide never changes once it's made, so there's no need to look inside. */
const hashOf = (kind: Kind, item: Item) => (kind === "guide" ? "made" : fingerprint(canonical(item)));

const tables = (db: TaleLeafDB) => ({
  book: db.books,
  note: db.notes,
  guide: db.guide,
  bookmark: db.bookmarks,
  word: db.words,
  tag: db.tags,
  theme: db.themes,
  folder: db.folders,
  headline: db.headlines,
  profile: db.profile,
  label: db.labels,
  guess: db.guesses,
});

export function tableOf(db: TaleLeafDB, kind: Kind) {
  return tables(db)[kind] as unknown as {
    toArray(): Promise<Item[]>;
    get(id: string): Promise<Item | undefined>;
    put(item: Item): Promise<unknown>;
    delete(id: string): Promise<void>;
  };
}

/** When something first seen by a scan was last changed, as far as can be told. */
function ageOf(kind: Kind, item: Item): number {
  if (kind === "note" || kind === "bookmark" || kind === "word") return (item as Note).createdAt;
  if ("changedAt" in item) return item.changedAt;
  // A book that was only just added says nothing about where you'd got to elsewhere.
  if (kind === "book") return (item as Book).lastReadAt ?? 0;
  return 0;
}

/** Notes what has changed on this device since last time. */
export async function scan(db: TaleLeafDB, kinds: readonly Kind[] = KINDS, now = Date.now()): Promise<void> {
  for (const kind of kinds) {
    await db.transaction("rw", [...Object.values(tables(db)), db.synced], async () => {
      const items =
        kind === "guide"
          ? (await db.guide.toCollection().primaryKeys()).map((id) => ({ id }) as GuidePart)
          : await tableOf(db, kind).toArray();
      const known = new Map((await db.synced.where("kind").equals(kind).toArray()).map((s) => [s.id, s]));
      const changes: SyncState[] = [];
      for (const item of items) {
        const hash = hashOf(kind, item);
        const state = known.get(item.id);
        known.delete(item.id);
        if (state?.hash === hash) {
          // From before copies were kept. It hasn't changed since it was synced, so it's the one to keep.
          if (kind === "book" && state.base === undefined && !state.dirty)
            changes.push({ ...state, base: clean(item) as Book });
          continue;
        }
        const changedAt = state ? Math.max(now, state.changedAt + 1) : ageOf(kind, item);
        const base = kind === "book" && { base: state?.base ?? null, seen: state?.seen };
        changes.push({ key: keyOf(kind, item.id), kind, id: item.id, hash, changedAt, dirty: 1, ...base });
      }
      for (const state of known.values()) {
        if (!state.hash) continue;
        const base = kind === "book" && { base: null };
        changes.push({ ...state, hash: "", changedAt: Math.max(now, state.changedAt + 1), dirty: 1, ...base });
      }
      await db.synced.bulkPut(changes);
    });
  }
}

/** Brings this device and the account up to date with each other. */
export async function sync(db: TaleLeafDB, remote: Remote): Promise<void> {
  await scan(db);
  await measure(db);
  await receive(db, remote);
  await send(db, remote);
}

/** Everything that hasn't reached the account, and would be lost if this browser were cleared. */
export const waiting = (db: TaleLeafDB): Promise<number> => db.synced.where("dirty").above(0).count();

/** What can't be sent until it's made smaller. */
export const tooBig = (db: TaleLeafDB): Promise<SyncState[]> => db.synced.where("dirty").equals(2).toArray();

/** TaleLeaf used to leave out anything this long, in characters, and yet count it as sent. */
const ONCE_LEFT_OUT = 65_000;

/** Finds, once, what an older version of the app left out, so that it's sent or known to be too big. */
async function measure(db: TaleLeafDB) {
  if (await db.meta.get("measured")) return;
  await db.transaction("rw", [...Object.values(tables(db)), db.synced, db.meta], async () => {
    for (const state of await db.synced.where("dirty").equals(0).toArray()) {
      const item = state.hash && (await tableOf(db, state.kind).get(state.id));
      if (item && JSON.stringify(item).length >= ONCE_LEFT_OUT) await db.synced.update(state.key, { dirty: 1 });
    }
    await db.meta.put({ key: "measured", value: 1 });
  });
}

async function receive(db: TaleLeafDB, remote: Remote) {
  const joined = (await db.meta.get("joined")) !== undefined;
  // An older version of the app skips the kinds it doesn't know. Once it knows more, it has to go back for them.
  if ((await db.meta.get("kinds"))?.value !== KINDS.length) {
    await db.transaction("rw", db.meta, async () => {
      await db.meta.delete("cursor");
      await db.meta.put({ key: "kinds", value: KINDS.length });
    });
  }
  let guides = false;
  for (;;) {
    const after = (await db.meta.get("cursor"))?.value ?? 0;
    const rows = await remote.pull(Number(after));
    if (rows.length === 0) break;
    guides ||= rows.some((r) => r.kind === "guide");
    await takeAll(db, rows, joined, rows.at(-1)!.seq);
  }
  await db.meta.put({ key: "joined", value: 1 });
  if (!guides) return;
  // Only now that everything has arrived is it clear which guide is the longest.
  await db.transaction("rw", db.guide, async () => {
    const guides = new Map<string, GuidePart[]>();
    for (const part of await db.guide.toArray()) {
      const name = `${part.bookId}:${part.version ?? 1}`;
      guides.set(name, [...(guides.get(name) ?? []), part]);
    }
    for (const parts of guides.values()) await db.guide.bulkDelete(rivals(parts).map((p) => p.id));
  });
  await scan(db, ["guide"]);
}

async function takeAll(db: TaleLeafDB, rows: Row[], joined: boolean, cursor?: number) {
  const all = [...new Set([...db.aboutBooks, ...Object.values(tables(db)), db.synced, db.meta])];
  await db.transaction("rw", all, async () => {
    // Something may have changed here while that was on its way.
    await scan(db);
    for (const row of rows) await take(db, row, joined);
    if (cursor !== undefined) await db.meta.put({ key: "cursor", value: cursor });
  });
}

async function take(db: TaleLeafDB, { kind, id, data, changed_at, seq }: Row, joined: boolean) {
  // From a newer version of the app, open on another device.
  if (!KINDS.includes(kind)) return;
  const key = keyOf(kind, id);
  const state = await db.synced.get(key);
  const hash = data ? hashOf(kind, data) : "";
  const base = kind === "book" && { base: data as Book | null, seen: seq };
  if (state?.hash === hash) {
    // The same already, often because it came from here. The account's time is the one to go by.
    await db.synced.update(key, { changedAt: changed_at, dirty: 0, ...base });
    return;
  }
  if (!data && !joined && state?.hash) {
    // Deleted long ago elsewhere, but someone signing in for the first time shouldn't lose what they have here.
    await db.synced.update(key, { changedAt: Math.max(Date.now(), changed_at + 1), dirty: 1, ...base });
    return;
  }
  if (kind === "book" && data && state?.hash) {
    const mine = clean(await db.books.get(id)) as Book;
    const merged = mergeBooks(mine, data as Book, state.base ?? null, state.changedAt > changed_at);
    const mergedHash = hashOf(kind, merged);
    await db.books.put(merged);
    // If that isn't what the account has, it has to be sent, as a later change than the account's.
    const news = mergedHash !== hash;
    const changedAt = news ? Math.max(state.changedAt, changed_at + 1) : changed_at;
    await db.synced.put({ key, kind, id, hash: mergedHash, changedAt, dirty: news ? 1 : 0, ...base });
    return;
  }
  if (state && state.changedAt > changed_at) {
    // This device has something later, so make sure it gets sent.
    await db.synced.update(key, { dirty: state.dirty || 1, ...base });
    return;
  }
  if (state?.hash && state.dirty && !fits(clean(await tableOf(db, kind).get(id)))) {
    // This is the only copy there is, and it may have been waiting for a long time to be made shorter.
    await db.synced.update(key, { changedAt: changed_at + 1 });
    return;
  }
  if (data) await tableOf(db, kind).put(data);
  else if (kind === "book") await db.forget(id);
  else await tableOf(db, kind).delete(id);
  await db.synced.put({ key, kind, id, hash, changedAt: changed_at, dirty: 0, ...base });
}

const BATCH = 50;
/** How often to try to send a book that other devices keep changing. After that it waits for the next sync. */
const TRIES = 5;
/** In bytes, as in schema.sql. */
const BIGGEST = 200_000;

/** Whether the database has room for something. */
function fits(item: Item | null): boolean {
  const json = JSON.stringify(item);
  // A character takes three bytes at most.
  if (json.length * 3 <= BIGGEST) return true;
  // The database puts a space after each comma and colon. Counting those inside words too is close enough.
  const spaces = json.match(/[,:]/g)?.length ?? 0;
  return new TextEncoder().encode(json).length + spaces <= BIGGEST;
}

/** Drops the few characters that a database can't hold, such as half an emoji. */
function clean(item: Item | undefined): Item | null {
  if (!item) return null;
  return JSON.parse(
    JSON.stringify(item, (_, v: unknown) => (typeof v === "string" ? v.toWellFormed().replaceAll("\0", "") : v)),
  ) as Item;
}

async function send(db: TaleLeafDB, remote: Remote) {
  const tries = new Map<string, number>();
  for (;;) {
    const { states, rows } = await db.transaction("r", [...Object.values(tables(db)), db.synced], async () => {
      const states = await db.synced
        .where("dirty")
        .equals(1)
        .filter((s) => (tries.get(s.key) ?? 0) < TRIES)
        .limit(BATCH)
        .toArray();
      const rows = await Promise.all(
        states.map(
          async ({ kind, id, hash, changedAt, seen }): Promise<Sent> => ({
            kind,
            id,
            data: hash ? clean(await tableOf(db, kind).get(id)) : null,
            changed_at: changedAt,
            ...(kind === "book" && { seen: seen ?? null }),
          }),
        ),
      );
      return { states, rows };
    });
    if (rows.length === 0) return;
    // The database turns down anything this big, and that would hold up everything else.
    const small = rows.map((r) => fits(r.data));
    const taken = await remote.push(rows.filter((_, i) => small[i]));
    const took = new Map(taken.map((r) => [keyOf(r.kind, r.id), r.seq]));
    const missed: string[] = [];
    await db.transaction("rw", db.synced, async () => {
      for (const [i, sent] of states.entries()) {
        if (sent.kind === "book" && small[i] && !took.has(sent.key)) {
          missed.push(sent.id);
          tries.set(sent.key, (tries.get(sent.key) ?? 0) + 1);
          continue;
        }
        // If it has changed again meanwhile, that still has to be sent.
        const state = await db.synced.get(sent.key);
        if (!state) continue;
        const base = sent.kind === "book" &&
          took.has(sent.key) && {
            base: state.hash ? (rows[i]!.data as Book | null) : null,
            seen: took.get(sent.key),
          };
        const dirty = state.changedAt === sent.changedAt && { dirty: small[i] ? (0 as const) : (2 as const) };
        await db.synced.update(sent.key, { ...dirty, ...base });
      }
    });
    // Another device got there first. Its change is put together with this one, which is then sent again.
    if (missed.length === 0) continue;
    const found = await remote.books(missed);
    await takeAll(db, found, true);
    // The account doesn't have these any more, so there's nothing to compare with.
    const gone = missed.filter((id) => !found.some((r) => r.id === id));
    await db.synced.bulkUpdate(gone.map((id) => ({ key: keyOf("book", id), changes: { seen: undefined } })));
  }
}
