import JSZip from "jszip";
import { blockStarts, chapterLength } from "./text";
import type { Refusal } from "./refusals";
import type { Block, Chapter, Footnote, Mark, ParsedBook, Picture } from "./types";

/** An error whose message is written for the reader and safe to show. */
export class BookError extends Error {
  constructor(
    message: string,
    /** What to explain to the reader, if the file could never be opened. */
    readonly refusal?: Refusal,
  ) {
    super(message);
  }
}

const MAX_BYTES = 100 * 1024 * 1024;

/** Pages that are packaging rather than story. */
const SKIPPED_PAGES = /\b(cover|titlepage|halftitlepage|halftitle|imprint|colophon|copyright-page|toc|landmarks|loi)\b/;

const SKIPPED_ELEMENTS = new Set(["script", "style", "head", "math", "audio", "video", "nav", "template"]);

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

  const title = clean(all(opf, "title")[0]?.textContent);
  await refuseProtected(zip, new Set(pages), title);

  const ncxId = all(opf, "spine")[0]?.getAttribute("toc") ?? "";
  const toc = await readToc(
    zip,
    [...manifest.values()].find((i) => i.properties.split(/\s+/).includes("nav"))?.path,
    manifest.get(ncxId)?.path,
  );

  const chapters: Draft[] = [];
  const targets = new Map<string, string>();
  for (const path of pages) {
    const page = await readPage(zip, path);
    if (!page) continue;
    const entries = toc.filter((entry) => entry.path === path);
    appendPage(chapters, page, entries, path);
  }
  // Notes are often kept in a file of their own, which isn't always one of the book's pages.
  const wanted = new Set(chapters.flatMap((c) => c.links.map((l) => l.path)));
  for (const path of wanted) {
    const page = await readPage(zip, path);
    if (!page) continue;
    for (const { fragment } of chapters.flatMap((c) => c.links).filter((l) => l.path === path)) {
      const text = noteText(page, fragment);
      if (text) targets.set(`${path}#${fragment}`, text);
    }
  }

  const story = chapters.filter((chapter) => chapter.blocks.length > 0);
  if (story.length === 0) throw new BookError("We couldn’t find any text in that book.");

  return {
    title: title || "Untitled",
    author: all(opf, "creator")
      .map((c) => clean(c.textContent))
      .filter(Boolean)
      .slice(0, 3)
      .join(", "),
    cover: await readCover(zip, opf, manifest),
    chapters: story.map(({ title, blocks }) => ({ title, blocks })),
    ...(await readExtras(zip, chapters, targets, manifest)),
  };
}

/** A chapter being put together, with what it has besides words. Each is before the block at `block`. */
interface Draft extends Chapter {
  images: { block: number; path: string; alt: string }[];
  links: { block: number; start: number; end: number; mark: string; path: string; fragment: string }[];
}

/** Anything smaller is an ornament between scenes, or a letter that starts a chapter. In pixels. */
const SMALLEST = 120;
const LONGEST_NOTE = 4000;

/** What a link's note says. Null if it doesn't lead to one. */
function noteText(page: Document, fragment: string): string | null {
  const target = [...page.querySelectorAll("[id]")].find((el) => el.getAttribute("id") === fragment);
  if (!target) return null;
  // Often the id is on the note's own number, with the words after it.
  const el = clean(target.textContent).length < 6 ? (target.closest("li, p, aside, dd, div") ?? target) : target;
  const text = clean(el.textContent)
    .replace(/\s*[↩↵⏎]\uFE0E?\s*$/u, "")
    .replace(/^[[(]?(\d{1,4}|[*†‡§])[\]).:]?\s+/, "");
  return text && text.length <= LONGEST_NOTE ? text : null;
}

/** Finds where the pictures and footnotes go, as places in the finished book. */
async function readExtras(
  zip: JSZip,
  chapters: Draft[],
  notes: Map<string, string>,
  manifest: Map<string, { path: string; type: string }>,
): Promise<Pick<ParsedBook, "extras" | "images">> {
  const images = new Map<string, Blob>();
  const pictures: Picture[] = [];
  const footnotes: Footnote[] = [];
  const types = new Map([...manifest.values()].map((item) => [item.path, item.type]));
  let index = 0;
  /** Pictures from pages with no words, such as a map at the front. They go before the next chapter. */
  let waiting: Draft["images"] = [];
  for (const chapter of chapters) {
    if (chapter.blocks.length === 0) {
      waiting.push(...chapter.images);
      continue;
    }
    const starts = blockStarts(chapter.blocks);
    const end = chapterLength(chapter);
    for (const image of [...waiting.map((w) => ({ ...w, block: 0 })), ...chapter.images]) {
      const type = types.get(image.path) ?? "";
      const data = /^image\/(jpeg|png|gif|webp|avif)$/.test(type) && (await zip.file(image.path)?.async("arraybuffer"));
      if (!data) continue;
      const blob = new Blob([data], { type });
      const size = await sizeOf(blob);
      if (!size || Math.max(size.width, size.height) < SMALLEST) continue;
      const id = `${pictures.length}`;
      images.set(id, blob);
      pictures.push({ id, chapter: index, at: starts[image.block] ?? end, ...size, alt: image.alt });
    }
    waiting = [];
    for (const { block, start, end, mark, path, fragment } of chapter.links) {
      const text = notes.get(`${path}#${fragment}`);
      const from = starts[block];
      // A link back to the text isn't a note, and neither is one to a whole chapter.
      if (text && from !== undefined)
        footnotes.push({ chapter: index, start: from + start, end: from + end, mark, text });
    }
    index++;
  }
  return { extras: { pictures, footnotes }, images };
}

async function sizeOf(image: Blob): Promise<{ width: number; height: number } | null> {
  if (typeof createImageBitmap === "undefined") return null;
  try {
    const bitmap = await createImageBitmap(image);
    const { width, height } = bitmap;
    bitmap.close();
    return { width, height };
  } catch {
    return null;
  }
}

/** Adds one file's text, starting a new chapter wherever the contents list says one begins. */
function appendPage(chapters: Draft[], page: Document, entries: TocEntry[], path: string) {
  const body = all(page, "body")[0];
  if (!body || isPackaging(body)) return;

  const opening = entries.find((entry) => !entry.fragment);
  const starts = new Map(entries.filter((e) => e.fragment).map((e) => [e.fragment, e.title]));

  // A file that the contents list doesn't mention carries on the chapter before it.
  const last = chapters.at(-1);
  const started = (title: string): Draft => ({ title, blocks: [], images: [], links: [] });
  let current = entries.length === 0 && last ? last : started(opening?.title ?? "");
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
        current = started(title);
        chapters.push(current);
      }
    },
    {
      onImage: (href, alt) => {
        current.images.push({ block: current.blocks.length, path: resolvePath(path, href).path, alt });
      },
      onLink: (link) => current.links.push({ ...link, block: current.blocks.length, ...resolvePath(path, link.href) }),
    },
  );

  for (const chapter of chapters) {
    chapter.title ||= chapter.blocks.find((b) => b.kind === "heading")?.text ?? "";
  }
}

interface Finds {
  onImage: (href: string, alt: string) => void;
  /** A footnote's mark. It's told of before the block it's in. */
  onLink: (link: { start: number; end: number; mark: string; href: string }) => void;
}

/** What the mark of a footnote looks like, where a book doesn't say that it is one. */
const MARK = /^[[(]?(\d{1,4}|[a-z]|[*†‡§]{1,3})[\])]?$/;

function readBlocks(
  root: Element,
  onBlock: (block: Block) => void,
  onId: (id: string) => void,
  { onImage, onLink }: Finds,
) {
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
    const href = el.getAttribute("href") ?? "";
    if (/\bnoteref\b/.test(type)) {
      const at = text.trimEnd().length;
      if (href.includes("#")) onLink({ start: at, end: at, mark: clean(el.textContent) || "*", href });
      return;
    }
    if (name === "img" || name === "image") {
      // Older books wrap a full-page picture in an svg.
      const src = el.getAttribute("src") ?? el.getAttributeNS("http://www.w3.org/1999/xlink", "href") ?? href;
      const alt = clean(el.getAttribute("alt"));
      if (src) onImage(src, /^(image|cover|picture|\[?image\]?)$/i.test(alt) ? "" : alt);
      return;
    }
    if (SKIPPED_ELEMENTS.has(name)) return;
    // The words inside a drawing are labels on it.
    if (name === "svg") {
      all(el, "image").forEach(visit);
      return;
    }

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
    if (name === "a" && href.includes("#") && MARK.test(text.slice(start).trim())) {
      onLink({ start, end: text.length, mark: text.slice(start).trim(), href });
    }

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
async function refuseProtected(zip: JSZip, pages: Set<string>, title: string) {
  const encryption = await readXml(zip, "META-INF/encryption.xml");
  if (!encryption) return;
  // Locked fonts are common and harmless. Locked pages can't be read.
  const locked = all(encryption, "CipherReference").some((ref) =>
    pages.has(resolvePath("", ref.getAttribute("URI") ?? "").path),
  );
  if (locked) {
    throw new BookError("This book is copy-protected by the store it came from, so TaleLeaf can’t open it.", {
      kind: "locked",
      name: title,
    });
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
