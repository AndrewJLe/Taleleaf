"use client";

import { useEffect, useRef, useState } from "react";
import { type Color, PLAIN } from "@/lib/colors";
import { type Definition, lookupFor } from "@/lib/dictionary";
import type { Guide, GuideEntry } from "@/lib/guide";
import type { Note, Source } from "@/lib/types";
import { MarkAction, MarkMenu, type MenuSpot } from "./MarkMenu";
import { AssignDrawer, DefineDrawer, type Drawer, NoteDrawer } from "./PassageDrawers";

interface Props {
  passage: Source;
  at: MenuSpot;
  /** The note it's a highlight of, if it is one. */
  note?: Note;
  /** What to open with. */
  start?: Drawer;
  guide: Guide;
  /** Who and what the page names. */
  here: GuideEntry[];
  onColor: (color: Color) => void;
  onWrite: (text: string) => void;
  onAsk: () => void;
  /** Asks what a word means where it is. */
  onExplain: (word: string) => void;
  /** Told what a word means once it's been looked up. */
  onDefined: (definition: Definition) => void;
  onAssign: (entry: GuideEntry) => void;
  onDelete: () => void;
  onClose: () => void;
}

/**
 * The menu for a highlight that was just clicked, or for selected words once something has been opened under
 * their menu. It no longer needs them to be selected, and stays until it's done with.
 */
export function HeldMenu({ passage, at, note, start, guide, here, onClose, ...on }: Props) {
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
      !(e.target instanceof Element && (menu.current?.contains(e.target) || e.target.closest("dialog")));
    const onDown = (e: Event) => {
      if (outside(e)) away();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector("dialog[open]")) close.current();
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
  const word = lookupFor(passage.quote);

  return (
    <MarkMenu
      ref={menu}
      label={note ? "Highlight" : "Selected text"}
      at={at}
      color={note && (passage.color ?? PLAIN)}
      // A highlight's colour can be tried out. Anything else is done once it's highlighted.
      onColor={note ? on.onColor : then(on.onColor)}
      drawer={
        drawer === "note" ? (
          <NoteDrawer
            id={`${passage.chapter}:${passage.start}:${passage.end}:${note?.id ?? passage.quote}`}
            saved={note?.text ?? ""}
            onChange={(is) => {
              unsaved.current = is;
            }}
            onSave={then(on.onWrite)}
            onCancel={onClose}
          />
        ) : drawer === "define" && word ? (
          <DefineDrawer word={word} onAsk={then(() => on.onExplain(word))} onFound={on.onDefined} />
        ) : drawer === "assign" ? (
          <AssignDrawer guide={guide} here={here} about={note?.about} onPick={then(on.onAssign)} />
        ) : null
      }
    >
      <MarkAction open={drawer === "note"} onClick={flip("note")}>
        {note?.text ? "Edit note" : "Note"}
      </MarkAction>
      <MarkAction open={drawer === "assign"} onClick={flip("assign")}>
        Add to…
      </MarkAction>
      {word && (
        <MarkAction open={drawer === "define"} onClick={flip("define")}>
          Define
        </MarkAction>
      )}
      <MarkAction onClick={then(on.onAsk)}>Ask</MarkAction>
      {note && (
        <MarkAction danger onClick={then(on.onDelete)}>
          Delete
        </MarkAction>
      )}
    </MarkMenu>
  );
}
