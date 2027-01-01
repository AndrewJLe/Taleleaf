// @vitest-environment node
import "fake-indexeddb/auto";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import Dexie from "dexie";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { bestChain, rivals } from "@/lib/chain";
import { bookKey, TaleLeafDB } from "@/lib/db";
import { canonical } from "@/lib/hash";
import { LONGEST } from "@/lib/limits";
import { type Remote, type Row, type Sent, scan, sync, tooBig, waiting } from "@/lib/sync";
import type { Book, GuidePart, Note } from "@/lib/types";

/** A real Postgres with TaleLeaf's own schema, and just enough of Supabase around it. */
let pg: PGlite;
const ADA = "00000000-0000-4000-8000-00000000000a";
const BOB = "00000000-0000-4000-8000-00000000000b";

beforeAll(async () => {
  pg = new PGlite();
  await pg.exec(`
    create role anon; create role authenticated;
    create schema auth; grant usage on schema auth to anon, authenticated;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('test.user', true), '')::uuid $$;
  `);
  const schema = await readFile("supabase/schema.sql", "utf8");
  await pg.exec(schema);
  // It says running it twice is safe.
  await pg.exec(schema);
}, 60_000);
afterAll(() => pg.close());

/** Runs something as a signed-in person would, with only their rights. */
function as<T>(user: string | null, run: (tx: { query: PGlite["query"] }) => Promise<T>): Promise<T> {
  return pg.transaction(async (tx) => {
    await tx.query("select set_config('test.user', $1, true)", [user ?? ""]);
    await tx.exec(`set local role ${user ? "authenticated" : "anon"}`);
    return run(tx as unknown as { query: PGlite["query"] });
  });
}

let online = true;
function account(user: string): Remote & { pushed: number } {
  const check = () => {
    if (!online) throw new Error("offline");
  };
  return {
    pushed: 0,
    async pull(after) {
      check();
      const { rows } = await as(user, (tx) =>
        tx.query<Row>("select kind, id, data, changed_at, seq from items where seq > $1 order by seq limit 3", [after]),
      );
      return rows.map((r) => ({ ...r, changed_at: Number(r.changed_at), seq: Number(r.seq) }));
    },
    async books(ids) {
      check();
      const { rows } = await as(user, (tx) =>
        tx.query<Row>("select kind, id, data, changed_at, seq from items where kind = 'book' and id = any($1)", [ids]),
      );
      return rows.map((r) => ({ ...r, changed_at: Number(r.changed_at), seq: Number(r.seq) }));
    },
    async push(rows) {
      check();
      this.pushed += rows.length;
      return as(user, async (tx) => {
        const kept: Pick<Row, "kind" | "id" | "seq">[] = [];
        for (const r of rows) {
          const values = [r.kind, r.id, r.data && JSON.stringify(r.data), r.changed_at];
          // The same three ways of writing as in account.ts.
          const { rows: written } = await (typeof r.seen === "number"
            ? tx.query<Row>(
                `update items set data = $3, changed_at = $4 where kind = $1 and id = $2 and seq = $5
                 returning kind, id, seq`,
                [...values, r.seen],
              )
            : tx.query<Row>(
                `insert into items (kind, id, data, changed_at) values ($1, $2, $3, $4)
                 on conflict (user_id, kind, id) do ${r.seen === null ? "nothing" : "update set data = excluded.data, changed_at = excluded.changed_at"}
                 returning kind, id, seq`,
                values,
              ));
          kept.push(...written.map((w) => ({ ...w, seq: Number(w.seq) })));
        }
        return kept;
      });
    },
  };
}

/** Sends as usual, but something else happens first, the first time. */
function meanwhile(what: () => Promise<unknown>): Remote["push"] {
  let done = false;
  return async (rows) => {
    if (!done) {
      done = true;
      await what();
    }
    return ada.push(rows);
  };
}

let count = 0;
let phone: TaleLeafDB;
let laptop: TaleLeafDB;
let ada: ReturnType<typeof account>;
beforeEach(async () => {
  online = true;
  await pg.exec(`delete from auth.users; insert into auth.users values ('${ADA}'), ('${BOB}')`);
  phone = new TaleLeafDB(`phone${++count}`);
  laptop = new TaleLeafDB(`laptop${count}`);
  ada = account(ADA);
});

const about = { title: "T", author: "A", chapterLengths: [100, 100] };
const id = bookKey(about);
const book = (over: Partial<Book> = {}): Book => ({
  ...about,
  id,
  place: { chapter: 0, offset: 0 },
  marker: { chapter: 0, offset: 0 },
  addedAt: 1,
  lastReadAt: null,
  ...over,
});
const note = (name: string, text = name): Note => ({
  id: name,
  bookId: id,
  chapter: 0,
  start: 0,
  end: 0,
  quote: "",
  text,
  createdAt: 1000,
});
const part = (name: string, index: number, prev: string | null): GuidePart => ({
  id: name,
  prev,
  version: 2,
  bookId: id,
  index,
  chapter: 0,
  start: index,
  end: index + 1,
  entries: [],
  merges: [],
  summary: name,
  tokens: { input: 1, output: 1 },
});
const texts = async (db: TaleLeafDB) => (await db.notes.toArray()).map((n) => n.text).sort();
const both = async () => {
  await sync(phone, ada);
  await sync(laptop, ada);
  await sync(phone, ada);
};

describe("two devices", () => {
  it("share sealed guesses, and know when one has been opened", async () => {
    await phone.books.add(book());
    const guess = { id: "g1", bookId: id, chapter: 0, offset: 5, text: "The butler", createdAt: 5, changedAt: 5 };
    await phone.guesses.add(guess);
    await both();
    expect(await laptop.guesses.toArray()).toEqual([guess]);
    await laptop.guesses.update("g1", { openedAt: 9, changedAt: 9 });
    await sync(laptop, ada);
    await sync(phone, ada);
    expect((await phone.guesses.get("g1"))?.openedAt).toBe(9);
    await phone.transaction("rw", phone.aboutBooks, () => phone.forget(id));
    await both();
    expect(await laptop.guesses.count()).toBe(0);
  });

  it("end up the same, and then stay quiet", async () => {
    await phone.books.add(book({ lastReadAt: 50, place: { chapter: 1, offset: 5 } }));
    await phone.notes.bulkAdd(["a", "b", "c", "d", "e"].map((n) => note(n)));
    await laptop.notes.add(note("f"));
    await both();
    expect(await texts(laptop)).toEqual(["a", "b", "c", "d", "e", "f"]);
    expect(await texts(phone)).toEqual(await texts(laptop));
    expect((await laptop.books.get(id))?.place).toEqual({ chapter: 1, offset: 5 });
    const { pushed } = ada;
    await both();
    expect(ada.pushed).toBe(pushed);
  });

  it("pass on edits and deletions, including to a device that was away", async () => {
    await phone.notes.bulkAdd([note("a"), note("b")]);
    await both();
    await phone.notes.update("a", { text: "better" });
    await phone.notes.delete("b");
    await both();
    expect(await texts(laptop)).toEqual(["better"]);
  });

  it("keep the later of two changes, whichever device syncs last", async () => {
    await phone.notes.add(note("a"));
    await both();
    // The laptop changes it while offline, and finds out about that then and there.
    await laptop.notes.update("a", { text: "older" });
    await scan(laptop, ["note"], Date.now() - 5000);
    await phone.notes.update("a", { text: "newer" });
    await both();
    await sync(laptop, ada);
    expect(await texts(phone)).toEqual(["newer"]);
    expect(await texts(laptop)).toEqual(["newer"]);
  });

  it("lose nothing when offline", async () => {
    await phone.notes.add(note("a"));
    online = false;
    await expect(sync(phone, ada)).rejects.toThrow("offline");
    await phone.notes.add(note("b"));
    await expect(sync(phone, ada)).rejects.toThrow("offline");
    online = true;
    await both();
    expect(await texts(laptop)).toEqual(["a", "b"]);
  });

  it("don't send someone back to the start when a book's file is added on a new device", async () => {
    await phone.books.add(
      book({ lastReadAt: 500, place: { chapter: 1, offset: 9 }, marker: { chapter: 1, offset: 9 } }),
    );
    await sync(phone, ada);
    await laptop.books.add(book({ addedAt: Date.now() }));
    await both();
    for (const db of [phone, laptop]) expect((await db.books.get(id))?.place).toEqual({ chapter: 1, offset: 9 });
  });

  it("delete a book everywhere, but only its file when asked", async () => {
    await phone.books.add(book({ lastReadAt: 5 }));
    await phone.notes.add(note("a"));
    await both();
    await laptop.texts.put({ bookId: id, chapters: [] });
    // Removing the file isn't something other devices hear about.
    await phone.texts.delete(id);
    await both();
    expect(await laptop.books.count()).toBe(1);

    await phone.forget(id);
    await both();
    expect(await laptop.books.count()).toBe(0);
    expect(await laptop.texts.count()).toBe(0);
    expect(await texts(laptop)).toEqual([]);
  });

  it("can add a book again after deleting it", async () => {
    await phone.books.add(book({ lastReadAt: 5 }));
    await both();
    await phone.forget(id);
    await both();
    await laptop.books.add(book({ lastReadAt: 7 }));
    await both();
    await both();
    expect(await phone.books.count()).toBe(1);
  });
});

describe("a book changed on two devices", () => {
  const at = (chapter: number, offset: number) => ({ chapter, offset });
  const read = (db: TaleLeafDB, chapter: number, offset: number, lastReadAt: number) =>
    db.books.update(id, { place: at(chapter, offset), marker: at(chapter, offset), lastReadAt });
  const get = async (db: TaleLeafDB) => (await db.books.get(id))!;
  const settled = async () => {
    await both();
    await both();
    expect(await get(phone)).toEqual(await get(laptop));
    const { pushed } = ada;
    await both();
    expect(ada.pushed).toBe(pushed);
    return get(phone);
  };
  beforeEach(async () => {
    await phone.books.add(book({ lastReadAt: 50, place: at(0, 5), marker: at(0, 5) }));
    await both();
  });

  it("keeps reading done offline when it's made a favorite elsewhere", async () => {
    await read(phone, 1, 9, 100);
    await scan(phone, ["book"], Date.now() - 5000);
    await laptop.books.update(id, { favorite: true });
    await sync(laptop, ada);
    expect(await settled()).toMatchObject({ favorite: true, place: at(1, 9), marker: at(1, 9), lastReadAt: 100 });
  });

  it("keeps the favorite when the reading is the later change", async () => {
    await laptop.books.update(id, { favorite: true });
    await scan(laptop, ["book"], Date.now() - 5000);
    await read(phone, 1, 9, 100);
    await sync(phone, ada);
    await sync(laptop, ada);
    expect(await settled()).toMatchObject({ favorite: true, place: at(1, 9) });
  });

  it("keeps the later of two changes to the same detail, and takes things away too", async () => {
    await phone.books.update(id, { favorite: true, look: { title: "Older" } });
    await both();
    await phone.books.update(id, { look: { title: "Old" } });
    await scan(phone, ["book"], Date.now() - 5000);
    await laptop.books.update(id, { favorite: undefined, look: { title: "New" } });
    await sync(laptop, ada);
    const { favorite, look } = await settled();
    expect(favorite).toBeUndefined();
    expect(look).toEqual({ title: "New" });
  });

  it("lets something just sent be taken back elsewhere", async () => {
    await phone.books.update(id, { favorite: true });
    await sync(phone, ada);
    await sync(laptop, ada);
    await laptop.books.update(id, { favorite: undefined });
    await sync(laptop, ada);
    expect((await settled()).favorite).toBeUndefined();
  });

  it("goes to the latest page, but remembers the furthest that's been read", async () => {
    await read(phone, 1, 50, 100);
    await laptop.books.update(id, { place: at(0, 2), lastReadAt: 200 });
    await sync(laptop, ada);
    expect(await settled()).toMatchObject({ place: at(0, 2), marker: at(1, 50) });
    // Both read on from there.
    await read(phone, 1, 90, 300);
    await read(laptop, 1, 60, 400);
    await sync(laptop, ada);
    expect(await settled()).toMatchObject({ place: at(1, 60), marker: at(1, 90) });
  });

  it("merges again if the account turned a change down", async () => {
    await read(phone, 1, 9, 100);
    await scan(phone, ["book"], Date.now() - 5000);
    // The laptop gets in between the phone asking for news and sending its own.
    const slow: Remote = {
      pull: (after) => ada.pull(after),
      books: (ids) => ada.books(ids),
      async push(rows) {
        await laptop.books.update(id, { favorite: true });
        await sync(laptop, ada);
        return ada.push(rows);
      },
    };
    await sync(phone, slow);
    expect(await settled()).toMatchObject({ favorite: true, place: at(1, 9) });
  });

  describe("at the same moment", () => {
    /** The laptop's change gets there after the phone has looked for news, and before the phone sends its own. */
    const clash = (change: () => Promise<unknown>) =>
      sync(phone, {
        ...ada,
        push: meanwhile(async () => {
          await change();
          // It was made before the phone's, so going by the time alone, the phone's would replace it.
          await scan(laptop, ["book"], Date.now() - 5000);
          await sync(laptop, ada);
        }),
      });

    it("keeps both changes", async () => {
      await read(phone, 1, 9, 100);
      await clash(() => laptop.books.update(id, { favorite: true }));
      expect(await settled()).toMatchObject({ favorite: true, place: at(1, 9), marker: at(1, 9) });
      expect(await waiting(phone)).toBe(0);
    });

    it("settles when neither knew the account had the book", async () => {
      await pg.exec("delete from items");
      for (const db of [phone, laptop]) await db.synced.clear();
      await read(phone, 1, 9, 100);
      await clash(() => laptop.books.update(id, { favorite: true }));
      expect(await settled()).toMatchObject({ place: at(1, 9) });
    });

    it("keeps both when an older version of the app didn't note which copy it knew", async () => {
      await read(phone, 1, 9, 100);
      await phone.synced.toCollection().modify((s) => {
        delete s.seen;
      });
      await clash(() => laptop.books.update(id, { favorite: true }));
      expect(await settled()).toMatchObject({ favorite: true, place: at(1, 9) });
    });

    it("settles when one of them deletes it", async () => {
      await phone.books.delete(id);
      await clash(() => laptop.books.update(id, { favorite: true }));
      await both();
      expect(await phone.books.count()).toBe(await laptop.books.count());
      expect(await waiting(phone)).toBe(0);
      expect(await waiting(laptop)).toBe(0);
    });

    it("gives up for now if the other never stops, without losing anything", async () => {
      await read(phone, 1, 9, 100);
      let rank = 0;
      const busy: Remote = {
        ...ada,
        async push(rows) {
          await laptop.books.update(id, { rank: ++rank });
          await sync(laptop, ada);
          return ada.push(rows);
        },
      };
      await sync(phone, busy);
      expect(await waiting(phone)).toBe(1);
      expect(await settled()).toMatchObject({ rank, place: at(1, 9) });
    });

    it("sends a book again if the account no longer has it", async () => {
      await pg.exec("delete from items");
      await read(phone, 1, 9, 100);
      await sync(phone, ada);
      expect(await waiting(phone)).toBe(0);
      expect(await settled()).toMatchObject({ place: at(1, 9) });
    });

    it("notices that a change got there even if the answer was lost", async () => {
      await read(phone, 1, 9, 100);
      const cut = async (rows: Sent[]) => ada.push(rows).then(() => Promise.reject(new Error("offline")));
      await expect(sync(phone, { ...ada, push: cut })).rejects.toThrow("offline");
      expect(await settled()).toMatchObject({ place: at(1, 9) });
      expect(await waiting(phone)).toBe(0);
    });
  });

  it("keeps a place that a device with an older version sends back", async () => {
    await read(phone, 1, 9, 100);
    await sync(phone, ada);
    // An older version sends the whole book as it knew it, because its own change was later.
    const old = book({ lastReadAt: 50, place: at(0, 5), marker: at(0, 5), favorite: true });
    await ada.push([{ kind: "book", id, data: old, changed_at: Date.now() }]);
    expect(await settled()).toMatchObject({ favorite: true, place: at(1, 9), marker: at(1, 9) });
  });

  it("works for books synced before this was possible", async () => {
    const forget = (db: TaleLeafDB) =>
      db.synced.toCollection().modify((s) => {
        delete (s as { base?: unknown }).base;
      });
    await forget(phone);
    await forget(laptop);
    // The laptop is updated first and then changed. The phone had already been read on.
    await scan(laptop);
    await read(phone, 1, 9, 100);
    await scan(phone, ["book"], Date.now() - 5000);
    await forget(phone);
    await laptop.books.update(id, { favorite: true });
    await sync(laptop, ada);
    expect(await settled()).toMatchObject({ favorite: true, place: at(1, 9) });
  });
});

describe("odd cases", () => {
  it("keeps what's here when signing in for the first time, even if it was deleted elsewhere", async () => {
    await phone.books.add(book({ lastReadAt: 5 }));
    await sync(phone, ada);
    await phone.forget(id);
    await sync(phone, ada);
    await laptop.books.add(book());
    await both();
    for (const db of [phone, laptop]) expect(await db.books.count()).toBe(1);
  });

  it("keeps a change made while others are arriving", async () => {
    await phone.notes.add(note("a"));
    await both();
    await phone.notes.update("a", { text: "from the phone" });
    await sync(phone, ada);
    const slow: Remote = {
      ...ada,
      push: (rows) => ada.push(rows),
      async pull(after) {
        const rows = await ada.pull(after);
        if (rows.length > 0) await laptop.notes.update("a", { text: "typed just now" });
        return rows;
      },
    };
    await sync(laptop, slow);
    await both();
    expect(await texts(phone)).toEqual(["typed just now"]);
    expect(await texts(laptop)).toEqual(["typed just now"]);
  });

  it("settles even if this device's clock runs ahead", async () => {
    await phone.notes.add({ ...note("a"), createdAt: Date.now() + 1e9 });
    await both();
    const { pushed } = ada;
    await both();
    expect(ada.pushed).toBe(pushed);
  });

  it("isn't held up by text the database can't hold", async () => {
    await phone.notes.bulkAdd([note("a", "half \ud83d and \0"), note("b"), note("big", "x".repeat(250_000))]);
    await both();
    expect(await texts(laptop)).toEqual(["b", "half \ufffd and "]);
    expect(await phone.notes.count()).toBe(3);
  });
});

describe("guides made on two devices at once", () => {
  it("settle on the longest, without mixing them", async () => {
    await phone.guide.bulkAdd([part("p0", 0, null), part("p1", 1, "p0")]);
    await laptop.guide.bulkAdd([part("l0", 0, null), part("l1", 1, "l0"), part("l2", 2, "l1")]);
    await both();
    await both();
    for (const db of [phone, laptop]) {
      expect((await db.guide.toArray()).map((p) => p.id).sort()).toEqual(["l0", "l1", "l2"]);
    }
  });

  it("share a start and then part ways", () => {
    const parts = [part("s", 0, null), part("a1", 1, "s"), part("b1", 1, "s"), part("b2", 2, "b1")];
    expect(bestChain(parts).map((p) => p.id)).toEqual(["s", "b1", "b2"]);
    expect(rivals(parts).map((p) => p.id)).toEqual(["a1"]);
  });

  it("wait for parts that haven't arrived rather than deleting what follows", () => {
    const parts = [part("a", 0, null), part("d", 3, "c")];
    expect(bestChain(parts).map((p) => p.id)).toEqual(["a"]);
    expect(rivals(parts)).toEqual([]);
  });

  it("understand guides from before sync", () => {
    const old = [0, 1, 2].map((i) => {
      const { prev: _, ...rest } = part(`x:2:${i}`, i, null);
      return rest;
    });
    const next = part("new", 3, "x:2:2");
    expect(bestChain([...old, next]).map((p) => p.id)).toEqual(["x:2:0", "x:2:1", "x:2:2", "new"]);
  });
});

describe("the database", () => {
  const add = (user: string | null, over: Record<string, unknown> = {}) =>
    as(user, (tx) => {
      const row = { kind: "note", id: "a", data: "{}", changed_at: 1, ...over };
      const keys = Object.keys(row);
      return tx.query(`insert into items (${keys}) values (${keys.map((_, i) => `$${i + 1}`)})`, Object.values(row));
    });
  const see = (user: string | null) => as(user, async (tx) => (await tx.query("select id from items")).rows.length);

  it("shows people only their own rows", async () => {
    await add(ADA);
    expect(await see(ADA)).toBe(1);
    expect(await see(BOB)).toBe(0);
    await expect(see(null)).rejects.toThrow(/permission denied/);
    await expect(add(null)).rejects.toThrow(/permission denied/);
  });

  it("won't let anyone write to, or as, someone else", async () => {
    await add(ADA);
    await expect(add(BOB, { user_id: ADA, id: "b" })).rejects.toThrow(/row-level security/);
    await as(BOB, (tx) => tx.query("update items set data = null, changed_at = 5"));
    await expect(as(ADA, (tx) => tx.query(`update items set user_id = '${BOB}', changed_at = 9`))).rejects.toThrow(
      /row-level security/,
    );
    const { rows } = await as(ADA, (tx) => tx.query<{ data: unknown }>("select data from items"));
    expect(rows).toEqual([{ data: {} }]);
  });

  it("turns down oversized and unknown things", async () => {
    await expect(add(ADA, { data: JSON.stringify("x".repeat(200_001)) })).rejects.toThrow(/check constraint/);
    await expect(add(ADA, { kind: "file" })).rejects.toThrow(/check constraint/);
  });

  it("doesn't let a clock that runs ahead win forever", async () => {
    await add(ADA, { changed_at: Date.now() + 1e9 });
    const { rows } = await as(ADA, (tx) => tx.query<{ changed_at: number }>("select changed_at from items"));
    expect(Number(rows[0]!.changed_at)).toBeLessThanOrEqual(Date.now() + 1000);
  });

  it("deletes an account and all it holds, and no one else's", async () => {
    await add(ADA);
    await add(BOB);
    await expect(as(null, (tx) => tx.query("select delete_account()"))).rejects.toThrow(/permission denied/);
    await as(ADA, (tx) => tx.query("select delete_account()"));
    expect((await pg.query("select user_id from items")).rows).toEqual([{ user_id: BOB }]);
  });
});

it("gives existing books their new id, with everything attached", async () => {
  const old = new Dexie("upgrade");
  old.version(7).stores({
    books: "id, addedAt, lastReadAt",
    texts: "bookId",
    covers: "bookId",
    notes: "id, bookId",
    guide: "id, bookId",
    asked: "id, bookId",
    tidy: "bookId",
  });
  await old.table("books").add({ ...book({ lastReadAt: 3 }), id: "random" });
  await old.table("texts").add({ bookId: "random", chapters: [] });
  await old.table("notes").add({ ...note("a"), bookId: "random" });
  await old.table("guide").add({ ...part("random:2:0", 0, null), bookId: "random" });
  old.close();

  const db = new TaleLeafDB("upgrade");
  expect((await db.books.toArray()).map((b) => [b.id, b.lastReadAt])).toEqual([[id, 3]]);
  for (const table of [db.texts, db.notes, db.guide]) {
    expect((await table.toArray()).map((row) => row.bookId)).toEqual([id]);
  }
});

it("turns named highlight colours into tags when TaleLeaf is updated", async () => {
  const old = new Dexie("named");
  old.version(11).stores({ books: "id", notes: "id, bookId", tags: "id", themes: "id", labels: "id, bookId" });
  await old.table("notes").add({ ...note("a"), quote: "words", color: "yellow" });
  await old.table("tags").add({ id: "yellow", name: "Clues", on: true, changedAt: 0 });
  old.close();

  const db = new TaleLeafDB("named");
  const [tag] = await db.labels.toArray();
  expect(tag).toMatchObject({ name: "Clues", bookId: note("a").bookId });
  expect((await db.notes.toArray())[0]).toMatchObject({ color: "yellow", tags: [tag!.id] });
  expect((await db.tags.get("yellow"))!.name).toBe("");
});

it("compares values whatever order their keys are in", () => {
  expect(canonical({ b: 1, a: { d: undefined, c: [2, 1] } })).toBe(canonical({ a: { c: [2, 1] }, b: 1 }));
  expect(canonical([1, 2])).not.toBe(canonical([2, 1]));
});

describe("what readers make and arrange", () => {
  it("reaches their other devices", async () => {
    await phone.themes.add({ id: "t1", name: "Mine", inks: [], changedAt: 5 });
    await phone.folders.add({ id: "f1", scope: "books", name: "Mysteries", rank: 1, items: [id], changedAt: 5 });
    await phone.headlines.add({ id: "h1", bookId: id, kind: "character", name: "Holmes", text: "Hm", changedAt: 5 });
    await phone.labels.add({ id: "l1", bookId: id, name: "clue", shade: [43, 88, 76], changedAt: 5 });
    await phone.profile.put({ id: "me", name: "Ada", changedAt: 5 });
    await laptop.profile.put({ id: "me", name: "Older", changedAt: 4 });
    await both();
    expect((await laptop.themes.toArray()).map((t) => t.name)).toEqual(["Mine"]);
    expect((await laptop.folders.get("f1"))?.items).toEqual([id]);
    expect(await laptop.headlines.count()).toBe(1);
    expect((await laptop.labels.get("l1"))?.name).toBe("clue");
    expect((await laptop.profile.get("me"))?.name).toBe("Ada");
    await laptop.folders.delete("f1");
    await both();
    expect(await phone.folders.count()).toBe(0);
  });

  it("arrive on a device that skipped them while it had an older version", async () => {
    await both();
    await phone.folders.add({ id: "f2", scope: "books", name: "Classics", rank: 1, items: [], changedAt: 5 });
    await sync(phone, account(ADA));
    // What an older version leaves behind: it has read everything, and kept what it knew.
    await laptop.meta.put({ key: "cursor", value: 1_000_000 });
    await laptop.meta.delete("kinds");
    await both();
    expect((await laptop.folders.get("f2"))?.name).toBe("Classics");
    const again = account(ADA);
    await sync(laptop, again);
    expect(again.pushed).toBe(0);
  });
});

describe("public profiles", () => {
  const add = (user: string, handle: string) =>
    as(user, (tx) =>
      tx.query(`insert into profiles (user_id, handle, data) values ($1, $2, '{"name":"x"}')`, [user, handle]),
    );
  const seen = (handle: string) => pg.query(`select public_profile($1) as data`, [handle]);

  it("can be seen by anyone with the address, and changed only by their owner", async () => {
    await add(ADA, "ada-0123456789");
    await pg.transaction(async (tx) => {
      await tx.exec("set local role anon");
      expect((await tx.query(`select public_profile('ada-0123456789') as data`)).rows).toEqual([
        { data: { name: "x" } },
      ]);
      expect((await tx.query(`select public_profile('ada') as data`)).rows).toEqual([{ data: null }]);
    });
    await expect(
      pg.transaction(async (tx) => {
        await tx.exec("set local role anon");
        await tx.query("select * from profiles");
      }),
    ).rejects.toThrow(/permission denied/);
    await as(BOB, async (tx) => {
      expect((await tx.query("select * from profiles")).rows).toEqual([]);
      await tx.query(`update profiles set data = '{}'`);
      await tx.query("delete from profiles");
    });
    await expect(add(BOB, "ada-0123456789")).rejects.toThrow(/unique/);
    await expect(
      as(BOB, (tx) =>
        tx.query(`insert into profiles (user_id, handle, data) values ($1, 'bob-0123456789', '{}')`, [ADA]),
      ),
    ).rejects.toThrow(/row-level security/);
    expect((await seen("ada-0123456789")).rows).toEqual([{ data: { name: "x" } }]);
    await as(ADA, (tx) => tx.query("delete from profiles where user_id = $1", [ADA]));
    expect((await seen("ada-0123456789")).rows).toEqual([{ data: null }]);
  });
});

describe("things too big for the account", () => {
  const big = "x".repeat(250_000);

  it("still count as unsent, so clearing this browser warns before losing them", async () => {
    await phone.notes.bulkAdd([note("a"), note("big", big)]);
    await both();
    expect(await texts(laptop)).toEqual(["a"]);
    expect(await waiting(phone)).toBe(1);
    expect(await waiting(laptop)).toBe(0);
    expect((await tooBig(phone)).map((s) => s.id)).toEqual(["big"]);
  });

  it("arrive once they've been made shorter", async () => {
    await phone.notes.add(note("big", big));
    await both();
    await phone.notes.update("big", { text: "short" });
    await both();
    expect(await texts(laptop)).toEqual(["short"]);
    expect(await waiting(phone)).toBe(0);
  });

  it("don't include a long note that the database has room for", async () => {
    const long = "x".repeat(70_000);
    await phone.notes.add(note("long", long));
    await both();
    expect(await texts(laptop)).toEqual([long]);
  });

  it("are measured the way the database does", async () => {
    // Three bytes each, and quotes and new lines take two.
    await phone.notes.bulkAdd([note("wide", "字".repeat(66_000)), note("lines", '"\n'.repeat(49_000))]);
    await phone.notes.add(note("over", "字".repeat(67_000)));
    await both();
    expect((await laptop.notes.toArray()).map((n) => n.id).sort()).toEqual(["lines", "wide"]);
    expect((await tooBig(phone)).map((s) => s.id)).toEqual(["over"]);
  });

  it("aren't replaced or deleted by a change from another device", async () => {
    await phone.notes.bulkAdd([note("a"), note("b")]);
    await both();
    await phone.notes.update("a", { text: big });
    await phone.notes.update("b", { text: big });
    await scan(phone, ["note"], Date.now() - 5000);
    await sync(phone, ada);
    await laptop.notes.update("a", { text: "changed later" });
    await laptop.notes.delete("b");
    await both();
    expect(await texts(phone)).toEqual([big, big]);
    expect(await waiting(phone)).toBe(2);
    await phone.notes.update("a", { text: "made shorter" });
    await phone.notes.update("b", { text: "made shorter too" });
    await both();
    expect(await texts(laptop)).toEqual(["made shorter", "made shorter too"]);
  });

  it("are found again after an older version marked them as sent", async () => {
    await phone.notes.bulkAdd([note("a"), note("big", big), note("long", "x".repeat(70_000))]);
    await scan(phone);
    await phone.synced.toCollection().modify({ dirty: 0 });
    await both();
    expect((await tooBig(phone)).map((s) => s.id)).toEqual(["big"]);
    expect((await laptop.notes.toArray()).map((n) => n.id)).toEqual(["long"]);
  });

  it("don't include any note within the cap, whatever it's written in", async () => {
    await phone.notes.add({ ...note("full", "字".repeat(LONGEST.note)), quote: "字".repeat(20_000) });
    await both();
    expect(await laptop.notes.count()).toBe(1);
  });
});
