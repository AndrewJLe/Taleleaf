import { readFile } from "node:fs/promises";
import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { BookError, parseEpub } from "@/lib/epub";
import { wrongFile } from "@/lib/refusals";

const page = (body: string, attrs = "") =>
  `<?xml version="1.0"?><html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>x</title></head><body ${attrs}>${body}</body></html>`;

async function epub(files: Record<string, string>, toc: string, extra: Record<string, string> = {}) {
  const zip = new JSZip();
  zip.file(
    "META-INF/container.xml",
    `<container xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OPS/book.opf"/></rootfiles></container>`,
  );
  const names = Object.keys(files);
  zip.file(
    "OPS/book.opf",
    `<package xmlns="http://www.idpf.org/2007/opf"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>Test Book</dc:title><dc:creator>A. Writer</dc:creator></metadata><manifest><item id="nav" href="nav.xhtml" properties="nav" media-type="application/xhtml+xml"/>${names.map((n, i) => `<item id="p${i}" href="${n}" media-type="application/xhtml+xml"/>`).join("")}</manifest><spine>${names.map((_, i) => `<itemref idref="p${i}"/>`).join("")}</spine></package>`,
  );
  zip.file("OPS/nav.xhtml", page(`<nav epub:type="toc"><ol>${toc}</ol></nav>`));
  for (const [name, source] of Object.entries(files)) zip.file(`OPS/${decodeURIComponent(name)}`, source);
  for (const [name, source] of Object.entries(extra)) zip.file(name, source);
  return new Blob([await zip.generateAsync({ type: "arraybuffer" })]);
}

describe("parseEpub", () => {
  it("reads the sample book", async () => {
    const file = await readFile("public/samples/hound-of-the-baskervilles.epub");
    const book = await parseEpub(new Blob([new Uint8Array(file)]));
    expect(book.title).toBe("The Hound of the Baskervilles");
    expect(book.author).toBe("Arthur Conan Doyle");
    expect(book.cover).not.toBeNull();
    const first = book.chapters.find((c) => c.title.includes("Mr. Sherlock Holmes"));
    expect(first?.blocks.find((b) => b.kind === "paragraph")?.text).toMatch(
      /^Mr\.\sSherlock Holmes, who was usually very late/,
    );
    expect(book.chapters.filter((c) => c.blocks.length > 5)).toHaveLength(15);
    expect(book.chapters.map((c) => c.title).join()).not.toMatch(/colophon|imprint|uncopyright/i);
  });

  it("collapses white space and keeps italics in the right place", async () => {
    const book = await parseEpub(
      await epub({ "a.xhtml": page("<p>One\n   <i>two</i>  three<br/>four</p>") }, `<li><a href="a.xhtml">A</a></li>`),
    );
    const block = book.chapters[0]!.blocks[0]!;
    expect(block.text).toBe("One two three\nfour");
    expect(block.marks.map((m) => block.text.slice(m.start, m.end))).toEqual(["two"]);
  });

  it("splits one file into chapters, and joins a chapter split across files", async () => {
    const book = await parseEpub(
      await epub(
        {
          "a%20b.xhtml": page(`<h2 id="one">One</h2><p>first</p><h2 id="two">Two</h2><p>second</p>`),
          "c.xhtml": page("<p>still second</p>"),
        },
        `<li><a href="a%20b.xhtml#one">One</a></li><li><a href="a%20b.xhtml#two">Two</a></li>`,
      ),
    );
    expect(book.chapters.map((c) => [c.title, c.blocks.map((b) => b.text)])).toEqual([
      ["One", ["One", "first"]],
      ["Two", ["Two", "second", "still second"]],
    ]);
  });

  it("reads pages that aren't valid XHTML", async () => {
    const broken = `<html><head><title/></head><body><p>Fish&nbsp;&amp; chips<p>More</body></html>`;
    const book = await parseEpub(await epub({ "a.xhtml": broken }, `<li><a href="a.xhtml">A</a></li>`));
    expect(book.chapters[0]!.blocks.map((b) => b.text)).toEqual(["Fish\u00a0& chips", "More"]);
  });

  it("never carries scripts or note markers into the text", async () => {
    const book = await parseEpub(
      await epub(
        { "a.xhtml": page(`<script>alert(1)</script><p>Safe<a epub:type="noteref" href="#n">1</a>.</p>`) },
        `<li><a href="a.xhtml">A</a></li>`,
      ),
    );
    expect(book.chapters[0]!.blocks.map((b) => b.text)).toEqual(["Safe."]);
  });

  it("explains copy protection, but allows locked fonts", async () => {
    const lock = (uri: string) => ({
      "META-INF/encryption.xml": `<encryption xmlns="urn:oasis:names:tc:opendocument:xmlns:container" xmlns:enc="http://www.w3.org/2001/04/xmlenc#"><enc:EncryptedData><enc:CipherData><enc:CipherReference URI="${uri}"/></enc:CipherData></enc:EncryptedData></encryption>`,
    });
    const files = { "a.xhtml": page("<p>Hi</p>") };
    const toc = `<li><a href="a.xhtml">A</a></li>`;
    await expect(parseEpub(await epub(files, toc, lock("OPS/a.xhtml")))).rejects.toThrow(/copy-protected/);
    await expect(parseEpub(await epub(files, toc, lock("OPS/a.xhtml")))).rejects.toMatchObject({
      refusal: { kind: "locked", name: "Test Book" },
    });
    await expect(parseEpub(await epub(files, toc, lock("OPS/font.otf")))).resolves.toBeTruthy();
  });

  it("knows other kinds of file by their names", () => {
    const kinds = ["a.acsm", "b.AZW3", "c.kfx", "d.mobi", "e.pdf", "f.docx", "pdf"].map((n) => wrongFile(n).refusal);
    expect(kinds.map((r) => r!.kind)).toEqual(["ticket", "kindle", "kindle", "kindle", "pdf", "other", "other"]);
    expect(kinds[0]!.name).toBe("a.acsm");
  });

  it("rejects files that aren't EPUBs", async () => {
    await expect(parseEpub(new Blob(["hello"]))).rejects.toBeInstanceOf(BookError);
  });
});
