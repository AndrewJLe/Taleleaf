"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";
import { type Color, PLAIN } from "@/lib/colors";
import { type Definition, lookupFor } from "@/lib/dictionary";
import { draftOf, useDrafts } from "@/lib/drafts";
import type { Card } from "@/lib/headlines";
import type { Guide, GuideEntry } from "@/lib/guide";
import type { Note, Source } from "@/lib/types";
import { MarkAction, MarkMenu, type MenuSpot } from "./MarkMenu";
import { NoteForm, type Written } from "./NoteForm";
import { Quote } from "./Quote";
import { NoteTags } from "./Tags";
import { AssignDrawer, DefineDrawer, type Drawer, TagDrawer, WhoDrawer } from "./PassageDrawers";

interface Props {
  bookId: string;
  passage: Source;
  at: MenuSpot;
  /** The top and bottom of words on a touch screen that this keeps off. */
  words?: { top: number; bottom: number };
  /** More to do with words that were just picked with a finger, over the buttons. */
  carry?: ReactNode;
  /** Copies the words. Only needed where the browser's own menu doesn't show. */
  onCopy?: () => void;
  /** The note it's a highlight of, if it is one. */
  note?: Note;
  /** What to open with. */
  start?: Drawer;
  /** Whose card is being changed, by their id in the guide. */
  who?: string;
  /** Who the words are the name of. */
  named: GuideEntry[];
  chapterLabel: (chapter: number) => string;
  guide: Guide;
  /** Who and what the page names. */
  here: GuideEntry[];
  onColor: (color: Color) => void;
  onWrite: (written: Written) => void;
  onTag: (id: string) => void;
  onUntag: (id: string) => void;
  /** How many notes have a tag. */
  tagCount: (id: string) => number;
  onAsk: () => void;
  /** Asks what a word means where it is. */
  onExplain: (word: string) => void;
  /** Told what a word means once it's been looked up. */
  onDefined: (definition: Definition) => void;
  onAssign: (entry: GuideEntry) => void;
  /** Opens the words that have been looked up. */
  onWords: () => void;
  onOpenProfile: (entry: GuideEntry) => void;
  onFirst: (entry: GuideEntry) => void;
  onCard: (entry: GuideEntry, card: Card) => void;
  onDelete: () => void;
  onClose: () => void;
}

/**
 * The menu for a highlight that was just clicked, or for selected words once something has been opened under
 * their menu. It no longer needs them to be selected, and stays until it's done with.
 */
export function HeldMenu({
  bookId,
  passage,
  at,
  words,
  carry,
  note,
  start,
  who,
  named,
  chapterLabel,
  guide,
  here,
  onClose,
  ...on
}: Props) {
  const [drawer, setDrawer] = useState(start);
  /** Whether words would be lost by closing it. */
  const unsaved = useRef(false);
  const menu = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });

  useEffect(() => {
    const away = () => {
      if (!unsaved.current) close.current();
    };
    const outside = (e: Event) =>
      !(e.target instanceof Element && (menu.current?.contains(e.target) || e.target.closest("dialog, [data-grip]")));
    const onDown = (e: Event) => {
      // Only once the press has reached what's under it. Closing unmarks the words, and a browser drops a touch on
      // something that has just been taken off the page.
      if (outside(e)) setTimeout(away);
    };
    const onKey = (e: KeyboardEvent) => {
      // Whatever is open on top of it closes first.
      if (e.key === "Escape" && !document.querySelector("dialog[open], :popover-open")) close.current();
    };
    const { innerWidth } = window;
    // A phone's keyboard changes the height, and moves the page to make room.
    const typing = () =>
      menu.current?.contains(document.activeElement) && document.activeElement?.matches("input, textarea");
    const onScroll = (e: Event) => {
      // The words it belongs to would move away from it.
      if (outside(e) && !typing()) away();
    };
    const onResize = () => {
      if (window.innerWidth !== innerWidth) away();
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    document.addEventListener("scroll", onScroll, { capture: true, passive: true });
    window.addEventListener("resize", onResize);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("scroll", onScroll, { capture: true });
      window.removeEventListener("resize", onResize);
    };
  }, []);

  const then =
    <T extends unknown[]>(action: (...args: T) => void) =>
    (...args: T) => {
      onClose();
      action(...args);
    };
  const flip = (next: Drawer) => () => {
    unsaved.current = false;
    setDrawer(drawer === next ? undefined : next);
  };
  /** Whether the note is already open beside the text. */
  const [beside] = useState(() => !!note && !!document.querySelector(`[data-card^="${CSS.escape(note.id)}:"]`));
  const word = lookupFor(passage.quote);
  const id = draftOf.passage(bookId, passage);
  const half = id in useDrafts();

  return (
    <MarkMenu
      ref={menu}
      label={note ? "Highlight" : "Selected text"}
      at={at}
      words={words}
      color={note && (passage.color ?? PLAIN)}
      about={
        carry && !drawer ? carry : note?.text &&
        !drawer &&
        !beside && (
          // Only as wide as the buttons make it.
          <div className="max-h-[40dvh] w-0 min-w-full overflow-y-auto overscroll-contain border-b border-line px-4.5 py-3.5 [scrollbar-width:thin]">
            <button
              title="Edit note"
              className="block w-full text-left whitespace-pre-wrap wrap-break-word pointer-coarse:text-[17px]"
              onClick={flip("note")}
            >
              {note.text}
            </button>
            {note.tags && <NoteTags note={note} className="mt-2" />}
          </div>
        )
      }
      // A highlight's colour can be tried out, and picking one doesn't interrupt a note. Otherwise that was all.
      onColor={note || drawer ? on.onColor : then(on.onColor)}
      drawer={
        drawer === "note" ? (
          <>
            {/* On a phone this covers the words it's about. */}
            {at === null && (
              <div className="mb-2 *:line-clamp-2">
                <Quote text={passage.quote} color={passage.color} />
              </div>
            )}
            <NoteForm
              bookId={bookId}
              draft={id}
              label="Your note"
              start={note}
              passage={passage}
              blank={!!note}
              onUnsaved={(is) => {
                unsaved.current = is;
              }}
              onSave={(written) => {
                on.onWrite(written);
                return true;
              }}
              onClose={onClose}
            />
          </>
        ) : drawer === "tag" ? (
          <TagDrawer bookId={bookId} has={note?.tags} counts={on.tagCount} onTag={on.onTag} onUntag={on.onUntag} />
        ) : drawer === "define" && word ? (
          <DefineDrawer
            word={word}
            onAsk={then(() => on.onExplain(word))}
            onFound={on.onDefined}
            onWords={then(on.onWords)}
          />
        ) : drawer === "who" && named.length > 0 ? (
          <WhoDrawer
            bookId={bookId}
            entries={named}
            start={who}
            chapterLabel={chapterLabel}
            onOpen={then(on.onOpenProfile)}
            onFirst={then(on.onFirst)}
            onSave={on.onCard}
            onUnsaved={(is) => {
              unsaved.current = is;
            }}
          />
        ) : drawer === "assign" ? (
          <AssignDrawer guide={guide} here={here} about={note?.about} onPick={then(on.onAssign)} />
        ) : null
      }
    >
      <MarkAction open={drawer === "tag"} onClick={flip("tag")}>
        Tag
      </MarkAction>
      <MarkAction open={drawer === "note"} onClick={flip("note")}>
        {half && drawer !== "note" ? "Continue note" : note?.text ? "Edit note" : "Note"}
      </MarkAction>
      <MarkAction open={drawer === "assign"} onClick={flip("assign")}>
        Add to…
      </MarkAction>
      {word && named.length === 0 && (
        <MarkAction open={drawer === "define"} onClick={flip("define")}>
          Define
        </MarkAction>
      )}
      <MarkAction onClick={then(on.onAsk)}>Ask</MarkAction>
      {on.onCopy && <MarkAction onClick={then(on.onCopy)}>Copy</MarkAction>}
      {note && (
        <MarkAction danger onClick={then(on.onDelete)}>
          Delete
        </MarkAction>
      )}
    </MarkMenu>
  );
}
