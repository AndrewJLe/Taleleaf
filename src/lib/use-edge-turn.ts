"use client";

import { type RefObject, useEffect, useLayoutEffect, useRef, useState } from "react";
import { beyond, brink } from "./gestures";
import type { View } from "./marker";
import { boxAt, locate } from "./pages";
import { offsetAt } from "./selection";

/** How long the mouse rests past the end of the page before it turns, in milliseconds. The same as in globals.css. */
const REST = 800;

interface Options {
  /** Everything around the text, and the text. */
  area: RefObject<HTMLElement | null>;
  flow: RefObject<HTMLElement | null>;
  /** What's on screen, or null while there are no pages to turn. */
  view: View | null;
  /** How long the chapter is. Words are only ever selected within one. */
  length: number;
  /** How far apart two columns of text are, in pixels. */
  step: number;
  onTurn: (by: 1 | -1) => void;
}

/**
 * Turns the page when words are being selected with a mouse that's held past the last or the first of them. Phones
 * select with handles that a page can't follow, so there it's done from the menu. See SelectionMenu.tsx.
 */
export function useEdgeTurn(options: Options) {
  const latest = useRef(options);
  useLayoutEffect(() => {
    latest.current = options;
  });
  /** Which way the page is about to turn. */
  const [waiting, setWaiting] = useState<1 | -1 | null>(null);
  /** Where the selection began, once a page has been turned to carry it on. */
  const carried = useRef<number | null>(null);
  /** The turn that has just been asked for. */
  const turned = useRef<1 | -1 | null>(null);
  const { view } = options;

  // What the mouse was over has gone, so the selection goes as far as the first word it meets.
  useLayoutEffect(() => {
    const by = turned.current;
    const el = latest.current.flow.current;
    if (!by || !view || !el) return;
    turned.current = null;
    meet(el, view, by);
  }, [view]);

  useEffect(() => {
    let dragging = false;
    /** The way the page just turned, until the mouse has come back to the text. Otherwise pages would keep turning. */
    let held: 1 | -1 | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let towards: 1 | -1 | null = null;
    let frame = 0;
    /** What the selection is kept to while the mouse is past the text. */
    let keep: (() => void) | null = null;

    function rest(by: 1 | -1 | null) {
      if (by === towards) return;
      towards = by;
      clearTimeout(timer);
      setWaiting(by);
      if (by) timer = setTimeout(() => turn(by), REST);
    }

    function turn(by: 1 | -1) {
      const from = began();
      rest(null);
      keep = null;
      if (from === null) return;
      held = by;
      carried.current = from;
      turned.current = by;
      latest.current.onTurn(by);
    }

    /** Where the selection began, if that's in this chapter. */
    function began(): number | null {
      const el = latest.current.flow.current;
      const selection = window.getSelection();
      if (!el || !selection?.anchorNode || selection.isCollapsed || !el.contains(selection.anchorNode)) return null;
      return offsetAt(el, selection.anchorNode, selection.anchorOffset);
    }

    /** Works out what the mouse is asking for. */
    function follow(event: PointerEvent) {
      const { area, flow, view, length, step } = latest.current;
      const el = flow.current;
      const around = area.current?.getBoundingClientRect();
      const from = began();
      keep = null;
      if (!el || !around || !view || from === null) return rest(null);
      const end = Math.max(view.from.offset, view.to.offset - 1);
      const first = boxAt(el, view.from.offset);
      const last = boxAt(el, end);
      if (!first || !last) return rest(null);
      const columns = { first, last, step };
      const mouse = { x: event.clientX, y: event.clientY };
      const past = beyond(mouse, columns);
      const here = from >= view.from.offset && from <= view.to.offset;
      const by = past ?? brink(mouse, here ? boxAt(el, from) : null, around, columns);
      if (by === null || by !== held) held = null;
      // Past the text, the browser goes for the nearest words, and those can be on a page that's out of sight.
      if (held) keep = () => meet(el, view, by!);
      else if (past) keep = () => extend(el, past === 1 ? end : view.from.offset, past === 1);
      const more = by === 1 ? view.to.offset < length : view.from.offset > 0;
      rest(by !== null && !held && more ? by : null);
    }

    const onDown = (event: PointerEvent) => {
      const inside = event.target instanceof Node && !!latest.current.area.current?.contains(event.target);
      dragging = inside && event.pointerType === "mouse" && event.button === 0;
      held = null;
      // With Shift, a click moves the end of the same selection.
      if (inside && !event.shiftKey) carried.current = null;
    };
    const onMove = (event: PointerEvent) => {
      if (!dragging) return;
      follow(event);
      // The browser changes the selection after this.
      cancelAnimationFrame(frame);
      if (keep) frame = requestAnimationFrame(() => keep?.());
    };
    const onUp = () => {
      if (!dragging) return;
      dragging = false;
      cancelAnimationFrame(frame);
      keep?.();
      keep = null;
      rest(null);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("pointermove", onMove);
    document.addEventListener("pointerup", onUp);
    document.addEventListener("pointercancel", onUp);
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerup", onUp);
      document.removeEventListener("pointercancel", onUp);
    };
  }, []);

  return { waiting, carried };
}

/** Moves the end of the selection that follows the mouse to a character, or just after it. */
function extend(el: HTMLElement, offset: number, after: boolean) {
  const spot = locate(el, offset);
  const selection = window.getSelection();
  if (spot && selection?.rangeCount) selection.extend(spot.node, after ? spot.at + 1 : spot.at);
}

/** Takes in only the first word of a page that was just turned to. Going back, that's the last one. */
function meet(el: HTMLElement, view: View, by: 1 | -1) {
  if (by === -1) return extend(el, Math.max(0, view.to.offset - 2), false);
  // Past a quote mark, which isn't a word.
  const spot = locate(el, view.from.offset);
  const skip = spot ? spot.node.data.slice(spot.at).search(/[\p{L}\p{N}]/u) : 0;
  extend(el, view.from.offset + Math.max(0, skip), true);
}
