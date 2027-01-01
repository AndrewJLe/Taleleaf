"use client";

import { type RefObject, useEffect, useLayoutEffect, useRef, useState } from "react";
import { corner } from "./gestures";
import type { View } from "./marker";
import { boxAt, locate } from "./pages";
import { charNear } from "./selection";
import { wordAt } from "./text";
import { REST } from "./use-edge-turn";

/** How long a finger rests before it's selecting, in milliseconds. */
const HOLD = 420;
/** How far it can stray before it's doing something else, in pixels. */
const SLACK = 8;
/** How long a page takes to turn, with a little to spare. Until then its words aren't where they'll be. */
const SETTLE = 380;

interface Span {
  start: number;
  end: number;
}

interface Options {
  area: RefObject<HTMLElement | null>;
  flow: RefObject<HTMLElement | null>;
  /** What's on screen, or null while there are no pages to select from. */
  view: View | null;
  /** The chapter's words. */
  text: string;
  /** How far apart two columns of text are, in pixels. */
  step: number;
  /** The words picked last, whose ends have grips. */
  picked: Span | null;
  onTurn: (by: 1 | -1) => void;
  /** A finger has started to select, or to move an end. */
  onStart: () => void;
  /** It has been lifted. */
  onPick: (span: Span) => void;
}

/** Whether words can be painted without changing the page's elements. */
const canPaint = () => "highlights" in CSS;

/**
 * Selecting words with a finger. Phones have their own way to do this, but they keep the finger to themselves, so the
 * page couldn't tell when it gets to the corner. Here, holding a finger down starts it, and holding it in the corner
 * turns the page. Afterwards the ends can be moved by their grips, which are marked with `data-grip`.
 */
export function useTouchSelect(options: Options) {
  const latest = useRef(options);
  useLayoutEffect(() => {
    latest.current = options;
  });
  const { area, flow, view } = options;
  const paged = view !== null;
  const [picking, setPicking] = useState<Span | null>(null);
  const [waiting, setWaiting] = useState<1 | -1 | null>(null);
  /** The page that was just turned to, and what to do when it's there. */
  const arrived = useRef<(() => void) | null>(null);

  useLayoutEffect(() => {
    const done = arrived.current;
    arrived.current = null;
    done?.();
  }, [view]);

  useLayoutEffect(() => {
    if (!picking || !canPaint() || !flow.current) return;
    const from = locate(flow.current, picking.start);
    const to = locate(flow.current, picking.end - 1);
    if (!from || !to) return;
    const range = document.createRange();
    range.setStart(from.node, from.at);
    range.setEnd(to.node, to.at + 1);
    CSS.highlights.set("picking", new Highlight(range));
    return () => void CSS.highlights.delete("picking");
  }, [flow, picking]);

  useEffect(() => {
    const el = area.current;
    if (!el || !paged) return;
    let hold: ReturnType<typeof setTimeout> | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let begin = { x: 0, y: 0 };
    /** What stays selected, whichever way the finger goes. */
    let anchor: Span | null = null;
    let span: Span | null = null;
    let moved = false;
    /** From the finger to the words it's moving, as a grip is beside them. */
    let off = { x: 0, y: 0 };
    let towards: 1 | -1 | null = null;
    /** The way the page just turned, until the finger has left the corner. Otherwise pages would keep turning. */
    let held: 1 | -1 | null = null;
    let turnedAt = -Infinity;
    /** What was touched. It goes on getting the touch even if it's taken off the page. */
    let touched: EventTarget | null = null;

    /** The browser's own selecting is off for fingers and on for a mouse, which a tablet can have both of. */
    const mode = (touch: boolean) => el.toggleAttribute("data-touch", touch);
    mode(window.matchMedia("(pointer: coarse)").matches);
    const onPointer = (event: PointerEvent) => mode(event.pointerType === "touch");

    function rest(by: 1 | -1 | null) {
      if (by === towards) return;
      towards = by;
      clearTimeout(timer);
      setWaiting(by);
      if (by) timer = setTimeout(() => turn(by), REST);
    }

    function show(next: Span) {
      if (span?.start === next.start && span.end === next.end) return;
      span = next;
      setPicking(next);
    }

    /** Selects from where it began to the word at a character. */
    function reach(at: number) {
      if (!anchor) return;
      const { text } = latest.current;
      let near = at;
      while (near > 0 && /\s/.test(text[near]!)) near--;
      if (near >= anchor.start && near < anchor.end) return show(anchor);
      const word = wordAt(text, near);
      show({ start: Math.min(anchor.start, word.start), end: Math.max(anchor.end, word.end) });
    }

    function turn(by: 1 | -1) {
      rest(null);
      held = by;
      turnedAt = performance.now();
      // The selection goes as far as the first word of the new page. Going back, that's the last one.
      arrived.current = () => {
        const { view, text } = latest.current;
        if (!view || !anchor) return;
        if (by === -1) return reach(view.to.offset - 1);
        const skip = text.slice(view.from.offset).search(/[\p{L}\p{N}]/u);
        reach(view.from.offset + Math.max(0, skip));
      };
      latest.current.onTurn(by);
    }

    function follow(x: number, y: number) {
      const { view, flow, step, text } = latest.current;
      const words = flow.current;
      if (!view || !words || performance.now() - turnedAt < SETTLE) return;
      const end = Math.max(view.from.offset, view.to.offset - 1);
      const first = boxAt(words, view.from.offset);
      const last = boxAt(words, end);
      if (!first || !last) return;
      const by = moved ? corner({ x, y }, el!.getBoundingClientRect(), { first, last, step }) : null;
      if (by === null || by !== held) held = null;
      const more = by === 1 ? view.to.offset < text.length : view.from.offset > 0;
      rest(by !== null && !held && more ? by : null);
      if (!held) reach(charNear(words, x, y, view.from.offset, end + 1, step));
    }

    function start(next: Span) {
      anchor = next;
      moved = false;
      held = null;
      turnedAt = -Infinity;
      latest.current.onStart();
    }

    function onStart(event: TouchEvent) {
      clearTimeout(hold);
      if (anchor || event.touches.length > 1 || (window.visualViewport?.scale ?? 1) > 1.01) return;
      const { target } = event;
      const touch = event.touches[0]!;
      const { flow, view, text, step, picked } = latest.current;
      const words = flow.current;
      if (!words || !view || !(target instanceof Element) || target.closest("[data-side]")) return;
      begin = { x: touch.clientX, y: touch.clientY };
      forget();
      touched = target;
      touched.addEventListener("touchmove", onMove as EventListener, { passive: false });
      touched.addEventListener("touchend", onEnd as EventListener);
      touched.addEventListener("touchcancel", onEnd as EventListener);

      const grip = target.closest<HTMLElement>("[data-grip]")?.dataset.grip;
      if (grip && picked) {
        const box = boxAt(words, grip === "start" ? picked.start : picked.end - 1);
        if (!box) return;
        // No scrolling, and no click when it's let go.
        if (event.cancelable) event.preventDefault();
        off = { x: (box.left + box.right) / 2 - begin.x, y: (box.top + box.bottom) / 2 - begin.y };
        start(grip === "start" ? { start: picked.end - 1, end: picked.end } : { start: picked.start, end: picked.start + 1 });
        show(picked);
        return;
      }
      off = { x: 0, y: 0 };
      if (!words.contains(target) || target.closest("[data-picture]")) return;
      hold = setTimeout(() => {
        const at = charNear(words, begin.x, begin.y, view.from.offset, view.to.offset, step);
        const box = boxAt(words, at);
        const near =
          box &&
          begin.x > box.left - 24 &&
          begin.x < box.right + 24 &&
          begin.y > box.top - 12 &&
          begin.y < box.bottom + 12;
        if (!near || !/\S/.test(text[at] ?? " ")) return;
        const word = wordAt(text, at);
        // One word on its own is for looking up, or to see who it is.
        const bare = text.slice(word.start, word.end).replace(/[^\p{L}\p{M}\p{N}]+$/u, "").length;
        const only = { start: word.start, end: bare ? word.start + bare : word.end };
        start(only);
        show(only);
      }, HOLD);
    }

    function onMove(event: TouchEvent) {
      const touch = event.touches[0];
      if (!touch) return;
      const far = Math.hypot(touch.clientX - begin.x, touch.clientY - begin.y) > SLACK;
      if (!anchor) {
        if (far) clearTimeout(hold);
        return;
      }
      if (event.cancelable) event.preventDefault();
      moved ||= far;
      if (moved) follow(touch.clientX + off.x, touch.clientY + off.y);
    }

    function onEnd(event: TouchEvent) {
      clearTimeout(hold);
      if (!anchor || event.touches.length > 0) return;
      // It isn't a tap.
      if (event.cancelable) event.preventDefault();
      const picked = span;
      stop();
      if (picked) latest.current.onPick(picked);
    }

    function stop() {
      anchor = null;
      span = null;
      arrived.current = null;
      rest(null);
      setPicking(null);
    }

    function forget() {
      touched?.removeEventListener("touchmove", onMove as EventListener);
      touched?.removeEventListener("touchend", onEnd as EventListener);
      touched?.removeEventListener("touchcancel", onEnd as EventListener);
      touched = null;
    }

    // Android's menu for a finger that's held down.
    const onMenu = (event: Event) => {
      if (el.hasAttribute("data-touch")) event.preventDefault();
    };

    el.addEventListener("pointerdown", onPointer, { capture: true });
    el.addEventListener("touchstart", onStart, { passive: false });
    el.addEventListener("contextmenu", onMenu);
    return () => {
      clearTimeout(hold);
      stop();
      forget();
      el.removeEventListener("pointerdown", onPointer, { capture: true });
      el.removeEventListener("touchstart", onStart);
      el.removeEventListener("contextmenu", onMenu);
    };
  }, [area, paged]);

  return {
    waiting,
    picking,
    /** What has to be marked in the text itself, where it can't be painted. */
    marked: picking && !canPaint() ? picking : null,
  };
}
