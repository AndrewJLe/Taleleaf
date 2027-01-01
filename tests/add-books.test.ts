import "fake-indexeddb/auto";
import { readFile } from "node:fs/promises";
import JSZip from "jszip";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, expect, it, vi } from "vitest";
import { addBooks, type Adding, endAdding, useAdding } from "@/lib/add-books";
import { db } from "@/lib/db";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

async function book(title: string, name = `${title}.epub`): Promise<File> {
  const zip = new JSZip();
  zip.file("META-INF/container.xml", `<container><rootfiles><rootfile full-path="b.opf"/></rootfiles></container>`);
  zip.file(
    "b.opf",
    `<package xmlns:dc="http://purl.org/dc/elements/1.1/"><metadata><dc:title>${title}</dc:title></metadata><manifest><item id="a" href="a.xhtml"/></manifest><spine><itemref idref="a"/></spine></package>`,
  );
  zip.file("a.xhtml", `<html xmlns="http://www.w3.org/1999/xhtml"><body><p>${title}</p></body></html>`);
  return new File([await zip.generateAsync({ type: "arraybuffer" })], name);
}

let seen: Adding | null = null;
function Watch() {
  seen = useAdding();
  return null;
}

beforeEach(async () => {
  endAdding();
  await Promise.all([db.books.clear(), db.texts.clear()]);
  await act(async () => createRoot(document.createElement("div")).render(createElement(Watch)));
});

const add = (...files: File[]) => act(() => addBooks(files));
const titles = async () => (await db.books.toArray()).map((b) => b.title).sort();

it("adds every book it can, and says why the others weren't", async () => {
  await add(
    await book("One"),
    new File(["x"], "broken.epub"),
    new File(["x"], "paper.pdf"),
    new File(["x"], "library.taleleaf"),
    await book("Two"),
  );
  expect(await titles()).toEqual(["One", "Two"]);
  expect(seen).toMatchObject({ now: null, done: 5, total: 5, added: 2, here: 0 });
  expect(seen!.failed.map((f) => f.name)).toEqual(["broken.epub", "paper.pdf", "library.taleleaf"]);
  expect(seen!.failed.map((f) => f.why).join()).toMatch(/readable EPUB.*open PDFs yet.*by itself/);
  // Only the PDF could never be opened, so only that gets help with finding one that can.
  expect(seen!.failed.map((f) => f.refused)).toEqual([false, true, false]);
});

it("tells books that were there already from new ones", async () => {
  await add(await book("One"), await book("One", "copy.epub"));
  expect(seen).toMatchObject({ added: 1, here: 1 });
  // A book that only came from another device gets its file.
  await db.texts.clear();
  await add(await book("One"), await book("Two"));
  expect(seen).toMatchObject({ added: 2, here: 0, total: 2 });
  expect(await titles()).toEqual(["One", "Two"]);
});

it("takes more books while it's busy", async () => {
  const [one, two, three] = [await book("One"), await book("Two"), await book("Three")];
  await act(async () => {
    const first = addBooks([one, two]);
    void addBooks([three]);
    endAdding();
    await first;
  });
  expect(seen).toMatchObject({ now: null, done: 3, total: 3, added: 3 });
});

it("doesn't try the rest once the browser is full", async () => {
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  const put = vi.spyOn(db.texts, "add").mockRejectedValue(new DOMException("full", "QuotaExceededError"));
  await add(await book("One"), await book("Two"));
  expect(put).toHaveBeenCalledTimes(1);
  expect(seen!.failed.map((f) => f.why).join()).toMatch(/enough storage.*enough storage/);
  put.mockRestore();
  error.mockRestore();
});

it("adds the sample beside another book", async () => {
  const sample = new File([new Uint8Array(await readFile("public/samples/hound-of-the-baskervilles.epub"))], "h.EPUB");
  await add(sample, await book("One"));
  expect(seen).toMatchObject({ added: 2, failed: [] });
});
