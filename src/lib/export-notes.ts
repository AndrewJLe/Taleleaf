import JSZip from "jszip";
import { highlightsOf } from "./text";
import type { Note } from "./types";

export interface Notebook {
  title: string;
  author: string;
  chapters: { name: string; notes: Note[] }[];
  /** The names of a note's tags. */
  tagsOf: (note: Note) => string[];
}

/** Characters that take up no space, which some books have between words. */
const tidy = (text: string) => text.replace(/[\u2060\u00ad\u200b]/g, "").replace(/\u00a0/g, " ");
const marksOf = (note: Note, { tagsOf }: Pick<Notebook, "tagsOf">) =>
  tagsOf(note)
    .map((t) => `#${t}`)
    .join(" ");

export function toMarkdown({ title, author, chapters, tagsOf }: Notebook): string {
  const lines = [`# ${title}`, ...(author ? ["", `*${author}*`] : [])];
  for (const { name, notes } of chapters) {
    lines.push("", `## ${name}`);
    for (const note of notes) {
      for (const { quote } of highlightsOf(note))
        lines.push(
          "",
          ...tidy(quote)
            .split("\n")
            .map((l) => `> ${l}`),
        );
      if (note.text) lines.push("", tidy(note.text));
      const tags = marksOf(note, { tagsOf });
      if (tags) lines.push("", `*${tags}*`);
    }
  }
  return lines.join("\n") + "\n";
}

export function toPlain({ title, author, chapters, tagsOf }: Notebook): string {
  const lines = [author ? `${title}, by ${author}` : title];
  for (const { name, notes } of chapters) {
    lines.push("", name.toUpperCase());
    for (const note of notes) {
      lines.push("", ...highlightsOf(note).map((h) => `“${tidy(h.quote)}”`));
      if (note.text) lines.push(tidy(note.text));
      const tags = tagsOf(note).map((t) => `#${t}`);
      if (tags.length > 0) lines.push(tags.join(" "));
    }
  }
  return lines.join("\n") + "\n";
}

const xml = (text: string) =>
  text
    // Word can't open a file with these in it.
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

/** The notes as a Word document. */
export async function toWord({ title, author, chapters, tagsOf }: Notebook): Promise<Blob> {
  const run = (text: string, look = "") =>
    tidy(text)
      .split("\n")
      .map(
        (line, i) =>
          `<w:r><w:rPr>${look}</w:rPr>${i ? "<w:br/>" : ""}<w:t xml:space="preserve">${xml(line)}</w:t></w:r>`,
      )
      .join("");
  const p = (style: string, runs: string) => `<w:p><w:pPr><w:pStyle w:val="${style}"/></w:pPr>${runs}</w:p>`;
  const body = [p("Title", run(title)), ...(author ? [p("Normal", run(author, "<w:i/>"))] : [])];
  for (const { name, notes } of chapters) {
    body.push(p("Heading1", run(name)));
    for (const note of notes) {
      for (const { quote } of highlightsOf(note)) body.push(p("Quote", run(quote)));
      if (note.text) body.push(p("Normal", run(note.text)));
      const tags = marksOf(note, { tagsOf });
      if (tags) body.push(p("Normal", run(tags, '<w:color w:val="6B7A73"/><w:sz w:val="18"/>')));
    }
  }
  const style = (id: string, name: string, more: string) =>
    `<w:style w:type="paragraph" w:styleId="${id}"${id === "Normal" ? ' w:default="1"' : ""}><w:name w:val="${name}"/>${more}</w:style>`;
  const zip = new JSZip();
  const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const w = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
  const office = "http://schemas.openxmlformats.org";
  zip.file(
    "[Content_Types].xml",
    `${head}<Types xmlns="${office}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`,
  );
  zip.file(
    "_rels/.rels",
    `${head}<Relationships xmlns="${office}/package/2006/relationships"><Relationship Id="rId1" Type="${office}/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`,
  );
  zip.file(
    "word/_rels/document.xml.rels",
    `${head}<Relationships xmlns="${office}/package/2006/relationships"><Relationship Id="rId1" Type="${office}/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
  );
  zip.file(
    "word/styles.xml",
    `${head}<w:styles ${w}>${style("Normal", "Normal", '<w:pPr><w:spacing w:after="120" w:line="276" w:lineRule="auto"/></w:pPr><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:sz w:val="22"/></w:rPr>')}${style("Title", "Title", '<w:basedOn w:val="Normal"/><w:rPr><w:b/><w:sz w:val="44"/></w:rPr>')}${style("Heading1", "heading 1", '<w:basedOn w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="360" w:after="120"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:sz w:val="28"/></w:rPr>')}${style("Quote", "Quote", '<w:basedOn w:val="Normal"/><w:pPr><w:spacing w:before="160" w:after="80"/><w:ind w:left="360"/></w:pPr><w:rPr><w:rFonts w:ascii="Georgia" w:hAnsi="Georgia"/></w:rPr>')}</w:styles>`,
  );
  zip.file(
    "word/document.xml",
    `${head}<w:document ${w}><w:body>${body.join("")}<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr></w:body></w:document>`,
  );
  return zip.generateAsync({
    type: "blob",
    mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  });
}
