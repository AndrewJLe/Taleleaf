"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";
import { discardDraft, useDraft } from "@/lib/drafts";
import { LONGEST, overBy } from "@/lib/limits";
import type { Links, NoteLink } from "@/lib/note-link";
import { pullTags, tagNamed } from "@/lib/note-tags";
import type { Source } from "@/lib/types";
import { LinkBoxes } from "./LinkBox";
import { Listener } from "./Listener";
import { TagRow } from "./Tags";

export interface Written {
  text: string;
  tags: string[];
  /** What it goes with, if it has no passage. */
  links: Links;
}

interface Props {
  bookId: string;
  /** What it's kept under until it's saved. */
  draft: string;
  label: string;
  /** What's saved already. */
  start?: { text: string; tags?: string[] };
  passage?: Source;
  /** Whether it can be saved without any words, as a highlight can. */
  blank?: boolean;
  /** What to offer to link it to. */
  link?: NoteLink;
  onLink?: (links: Links) => void;
  /** Says whether it could be saved. */
  onSave: (written: Written) => Promise<boolean> | boolean;
  /** After it's saved or cancelled. */
  onClose?: () => void;
  onUnsaved?: (unsaved: boolean) => void;
  /** More about the note, between its words and the buttons. */
  children?: ReactNode;
  /** Buttons after the usual ones. */
  aside?: ReactNode;
}

const NO_TAGS: string[] = [];
/** How long after the last letter Spring puts his pencil down, in milliseconds. */
const PAUSE = 1800;

/** Where every note is written and changed: its words, its tags and what it goes with. */
export function NoteForm(props: Props) {
  const {
    bookId,
    label,
    start,
    passage,
    blank = false,
    link,
    onLink,
    onSave,
    onClose,
    onUnsaved,
    children,
    aside,
  } = props;
  const tags = start?.tags ?? NO_TAGS;
  const draft = useDraft(props.draft, start?.text, { passage, tags });
  const [links, setLinks] = useState<Links>({ page: link?.page ?? true, chapter: link?.chapter ?? false });
  const box = useRef<HTMLTextAreaElement>(null);
  const text = draft.text.trim();
  // It's never cut short, not even when something long is pasted, so that no words go missing.
  const over = overBy(text, start?.text ?? "");
  const ready = over === 0 && (text !== "" || blank || (passage !== undefined && draft.tags.length > 0));

  /** How many letters have been written, and whether one was just now. */
  const [letters, setLetters] = useState(0);
  const [writing, setWriting] = useState(false);
  useEffect(() => {
    if (!letters) return;
    setWriting(true);
    const timer = setTimeout(() => setWriting(false), PAUSE);
    return () => clearTimeout(timer);
  }, [letters]);

  const tell = useRef(onUnsaved);
  useEffect(() => {
    tell.current = onUnsaved;
  });
  useEffect(() => tell.current?.(draft.unsaved), [draft.unsaved]);
  useEffect(() => {
    const el = box.current!;
    el.focus({ preventScroll: true });
    el.setSelectionRange(el.value.length, el.value.length);
  }, []);

  function write(value: string) {
    setLetters((n) => n + 1);
    const { text, names } = pullTags(value);
    draft.write(text);
    for (const name of names) void tagNamed(bookId, name).then((id) => id && draft.addTag(id));
  }

  async function save() {
    if (!ready) return;
    // One at the very end hasn't been finished with a space.
    const { text: left, names } = pullTags(`${draft.text}\n`);
    const typed = await Promise.all(names.map((name) => tagNamed(bookId, name)));
    const all = [...new Set([...draft.tags, ...typed.filter((id) => id !== null)])];
    if (!left.trim() && !blank && !(passage && all.length > 0)) return;
    if (!(await onSave({ text: left.trim(), tags: all, links }))) return;
    draft.done();
    onClose?.();
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <Listener
        writing
        mood={writing ? "writing" : "listening"}
        says={writing ? "Getting it all down…" : start?.text ? "What shall we change?" : "What’s on your mind?"}
        beat={letters}
        size={84}
      >
        <textarea
          ref={box}
          aria-label={label}
          aria-invalid={over > 0}
          placeholder={`${label}. Use # to add a tag`}
          rows={3}
          value={draft.text}
          onChange={(e) => write(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter" || !(e.ctrlKey || e.metaKey)) return;
            e.preventDefault();
            void save();
          }}
          className="block w-full resize-y rounded-[10px] bg-transparent px-3.5 py-2.5 outline-none placeholder:text-muted placeholder:opacity-100"
        />
      </Listener>
      <div role="status">
        {over > 0 && (
          <p className="mt-2 text-sm text-danger">
            {`${over.toLocaleString()} ${over === 1 ? "character" : "characters"} too long. Notes can have up to ${LONGEST.note.toLocaleString()}, so shorten this one or split it in two.`}
          </p>
        )}
      </div>
      <TagRow bookId={bookId} ids={draft.tags} onAdd={draft.addTag} onDrop={draft.dropTag} className="mt-2" />
      {children}
      {link && (
        <LinkBoxes
          link={link}
          value={links}
          onChange={(next) => {
            setLinks(next);
            onLink?.(next);
          }}
        />
      )}
      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        <button className="btn-main min-h-10.5 px-4" disabled={!ready}>
          Save
        </button>
        <button
          type="button"
          className="btn-plain min-h-10.5 px-4"
          onClick={() => {
            discardDraft(props.draft, start?.text ? "Your changes were discarded" : "Note discarded");
            onClose?.();
          }}
        >
          Cancel
        </button>
        {aside && <span className="ml-auto flex items-center">{aside}</span>}
      </div>
    </form>
  );
}
