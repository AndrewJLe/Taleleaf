import JSZip from "jszip";
import type { Block, Chapter, Mark, ParsedBook } from "./types";

/** An error whose message is written for the reader and safe to show. */
export class BookError extends Error {}

const MAX_BYTES = 100 * 1024 * 1024;

/** Pages that are packaging rather than story. */
const SKIPPED_PAGES = /\b(cover|titlepage|halftitlepage|halftitle|imprint|colophon|copyright-page|toc|landmarks|loi)\b/;

const SKIPPED_ELEMENTS = new Set([
  "script",
  "style",
  "head",
  "svg",
  "img",
  "math",
  "audio",
  "video",
  "nav",
  "template",
]);

const BLOCK_ELEMENTS = new Set([
  "address",
  "article",
  "aside",
  "blockquote",
  "body",
  "dd",
  "div",
  "dl",
  "dt",
  "figcaption",
  "figure",
  "footer",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "header",
  "hgroup",
  "hr",
  "li",
  "main",
  "ol",
  "p",
  "pre",
  "section",
  "table",
  "tbody",
  "td",
  "th",
  "thead",
  "tr",
  "ul",
]);

interface TocEntry {
  path: string;
  fragment: string;
  title: string;
}

export async function parseEpub(file: Blob): Promise<ParsedBook> {
  if (file.size > MAX_BYTES) throw new BookError("That file is over 100 MB, which is too large to open.");

  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(await file.arrayBuffer());
  } catch {
    throw new BookError("That file isn’t a readable EPUB.");
  }

  const container = await readXml(zip, "META-INF/container.xml");
  const opfPath = container && all(container, "rootfile")[0]?.getAttribute("full-path");
  const opf = opfPath ? await readXml(zip, opfPath) : null;
  if (!opfPath || !opf) throw new BookError("That file isn’t a readable EPUB.");

  const manifest = new Map(
    all(opf, "item").map((item) => [
      item.getAttribute("id") ?? "",
      {
        path: resolvePath(opfPath, item.getAttribute("href") ?? "").path,
        type: item.getAttribute("media-type") ?? "",
        properties: item.getAttribute("properties") ?? "",
      },
    ]),
  );
  const pages = all(opf, "itemref")
    .filter((ref) => ref.getAttribute("linear") !== "no")
    .map((ref) => manifest.get(ref.getAttribute("idref") ?? ""))
    .filter((item) => item !== undefined)
    .map((item) => item.path);

  await refuseProtected(zip, new Set(pages));

  const ncxId = all(opf, "spine")[0]?.getAttribute("toc") ?? "";
  const toc = await readToc(
    zip,
    [...manifest.values()].find((i) => i.properties.split(/\s+/).includes("nav"))?.path,
    manifest.get(ncxId)?.path,
  );

  const chapters: Chapter[] = [];
  for (const path of pages) {
    const page = await readPage(zip, path);
    if (!page) continue;
    const entries = toc.filter((entry) => entry.path === path);
    appendPage(chapters, page, entries);
  }

  const story = chapters.filter((chapter) => chapter.blocks.length > 0);
  if (story.length === 0) throw new BookError("We couldn’t find any text in that book.");

  return {
    title: clean(all(opf, "title")[0]?.textContent) || "Untitled",
    author: all(opf, "creator")
      .map((c) => clean(c.textContent))
      .filter(Boolean)
      .slice(0, 3)
      .join(", "),
    cover: await readCover(zip, opf, manifest),
    chapters: story,
  };
}

/** Adds one file's text, starting a new chapter wherever the contents list says one begins. */
function appendPage(chapters: Chapter[], page: Document, entries: TocEntry[]) {
  const body = all(page, "body")[0];
  if (!body || isPackaging(body)) return;

  const opening = entries.find((entry) => !entry.fragment);
  const starts = new Map(entries.filter((e) => e.fragment).map((e) => [e.fragment, e.title]));

  // A file that the contents list doesn't mention carries on the chapter before it.
  const last = chapters.at(-1);
  let current: Chapter = entries.length === 0 && last ? last : { title: opening?.title ?? "", blocks: [] };
  if (current !== last) chapters.push(current);

  readBlocks(
    body,
    (block) => current.blocks.push(block),
    (id) => {
      const title = starts.get(id);
      if (title === undefined) return;
      if (current.blocks.length === 0) {
        current.title = title;
      } else {
        current = { title, blocks: [] };
        chapters.push(current);
      }
    },
  );

  for (const chapter of chapters) {
    chapter.title ||= chapter.blocks.find((b) => b.kind === "heading")?.text ?? "";
  }
}

function readBlocks(root: Element, onBlock: (block: Block) => void, onId: (id: string) => void) {
  let text = "";
  let marks: Mark[] = [];
  let heading = false;

  const flush = () => {
    const body = text.trimEnd();
    if (body) {
      onBlock({
        kind: heading ? "heading" : "paragraph",
        text: body,
        marks: marks.map((m) => ({ ...m, end: Math.min(m.end, body.length) })).filter((m) => m.end > m.start),
      });
    }
    text = "";
    marks = [];
  };

  const visit = (node: Node) => {
    if (node.nodeType === 3 || node.nodeType === 4) {
      // Runs of white space count as one space, as they do on a web page.
      const run = (node.nodeValue ?? "").replace(/[ \t\r\n\f]+/g, " ");
      text += text === "" || /\s$/.test(text) ? run.trimStart() : run;
      return;
    }
    if (node.nodeType !== 1) return;

    const el = node as Element;
    const name = el.localName.toLowerCase();
    const type = epubType(el);
    if (SKIPPED_ELEMENTS.has(name) || /\bnoteref\b/.test(type)) return;

    const id = el.getAttribute("id");
    const isBlock = BLOCK_ELEMENTS.has(name);
    if (isBlock) flush();
    if (id) onId(id);

    if (name === "br") {
      text = text.trimEnd() + (text.trim() ? "\n" : "");
      return;
    }

    const wasHeading = heading;
    if (/^h[1-6]$/.test(name) || name === "hgroup") heading = true;
    const start = text.length;
    el.childNodes.forEach(visit);

    const kind =
      name === "i" || name === "em" || name === "cite" ? "em" : name === "b" || name === "strong" ? "strong" : null;
    if (kind && text.length > start) marks.push({ start, end: text.length, kind });

    if (isBlock) flush();
    heading = wasHeading;
  };

  root.childNodes.forEach(visit);
  flush();
}

function isPackaging(body: Element): boolean {
  if (SKIPPED_PAGES.test(epubType(body))) return true;
  const sections = [...body.children];
  return sections.length > 0 && sections.every((el) => SKIPPED_PAGES.test(epubType(el)));
}

/** Store-bought books are often locked. Say so, rather than show scrambled text. */
async function refuseProtected(zip: JSZip, pages: Set<string>) {
  const encryption = await readXml(zip, "META-INF/encryption.xml");
  if (!encryption) return;
  // Locked fonts are common and harmless. Locked pages can't be read.
  const locked = all(encryption, "CipherReference").some((ref) =>
    pages.has(resolvePath("", ref.getAttribute("URI") ?? "").path),
  );
  if (locked) {
    throw new BookError("This book is copy-protected by the store it came from, so TaleLeaf can’t open it.");
  }
}

async function readToc(zip: JSZip, navPath?: string, ncxPath?: string): Promise<TocEntry[]> {
  const nav = navPath ? await readPage(zip, navPath) : null;
  if (nav && navPath) {
    const lists = all(nav, "nav");
    const list = lists.find((el) => /\btoc\b/.test(epubType(el))) ?? lists[0];
    if (list) {
      return all(list, "a").map((a) => ({
        ...resolvePath(navPath, a.getAttribute("href") ?? ""),
        title: clean(a.textContent),
      }));
    }
  }
  const ncx = ncxPath ? await readXml(zip, ncxPath) : null;
  if (ncx && ncxPath) {
    return all(ncx, "navPoint").map((point) => ({
      ...resolvePath(ncxPath, all(point, "content")[0]?.getAttribute("src") ?? ""),
      title: clean(all(point, "text")[0]?.textContent),
    }));
  }
  return [];
}

async function readCover(
  zip: JSZip,
  opf: Document,
  manifest: Map<string, { path: string; type: string; properties: string }>,
): Promise<Blob | null> {
  const named =
    all(opf, "meta")
      .find((m) => m.getAttribute("name") === "cover")
      ?.getAttribute("content") ?? "";
  const item =
    [...manifest.values()].find((i) => i.properties.split(/\s+/).includes("cover-image")) ?? manifest.get(named);
  if (!item?.type.startsWith("image/")) return null;
  const data = await zip.file(item.path)?.async("arraybuffer");
  return data ? new Blob([data], { type: item.type }) : null;
}

async function readXml(zip: JSZip, path: string): Promise<Document | null> {
  const source = await zip.file(path)?.async("string");
  if (!source) return null;
  const doc = new DOMParser().parseFromString(source.replace(/^\uFEFF/, ""), "application/xml");
  return all(doc, "parsererror").length ? null : doc;
}

/** Pages should be strict XHTML, but many books aren't, so fall back to the forgiving parser. */
async function readPage(zip: JSZip, path: string): Promise<Document | null> {
  const source = await zip.file(path)?.async("string");
  if (!source) return null;
  const strict = new DOMParser().parseFromString(source.replace(/^\uFEFF/, ""), "application/xhtml+xml");
  if (!all(strict, "parsererror").length) return strict;
  // HTML ignores the slash in <title/>, which would swallow the rest of the page.
  const closed = source.replace(/<(a|b|div|em|i|p|script|span|strong|style|title)(\s[^<>]*)?\/>/gi, "<$1$2></$1>");
  return new DOMParser().parseFromString(closed, "text/html");
}

function all(root: Document | Element, name: string): Element[] {
  return [...root.getElementsByTagNameNS("*", name)];
}

function epubType(el: Element): string {
  return el.getAttributeNS("http://www.idpf.org/2007/ops", "type") ?? el.getAttribute("epub:type") ?? "";
}

function clean(text: string | null | undefined): string {
  return (text ?? "").replace(/\s+/g, " ").trim();
}

function resolvePath(from: string, href: string): { path: string; fragment: string } {
  const [rawPath = "", rawFragment = ""] = href.split("#");
  const decode = (s: string) => {
    try {
      return decodeURIComponent(s);
    } catch {
      return s;
    }
  };
  if (!rawPath) return { path: from, fragment: decode(rawFragment) };
  const parts = rawPath.startsWith("/") ? [] : from.split("/").slice(0, -1);
  for (const part of decode(rawPath).split("/")) {
    if (part === "..") parts.pop();
    else if (part && part !== ".") parts.push(part);
  }
  return { path: parts.join("/"), fragment: decode(rawFragment) };
}
