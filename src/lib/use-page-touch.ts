"use client";

import { type RefObject, useEffect, useLayoutEffect, useRef } from "react";
import { flushSync } from "react-dom";
import { heading, letGo, pinched, pulled } from "./gestures";

/** A finger that rests this long is selecting text, in milliseconds. */
const RESTED = 400;
/** How far back to look for how fast a finger is moving, in milliseconds. */
const RECENT = 90;
/** How often the text changes size during a pinch, in milliseconds. Each time, the chapter is laid out again. */
const RESIZE = 90;
const EASE = "cubic-bezier(0.25, 0.7, 0.25, 1)";

interface Options {
  /** What's touched. It's another element once `paged` changes. */
  area: RefObject<HTMLElement | null>;
  /** What moves with the finger. */
  sheet: RefObject<HTMLElement | null>;
  /** Whether there are pages to turn. */
  paged: boolean;
  /** Whether they move with the finger, or only turn once it has gone. */
  follows: boolean;
  /** How far apart two pages are, in pixels. */
  step: number;
  /** Whether there's a page on that side. Called when the page starts to move that way, to get it ready. */
  onPull: (by: 1 | -1) => boolean;
  /** The page has been let go, and didn't turn. */
  onStay: () => void;
  /** Turns the page. `moved` means that it's already where it should be. */
  onTurn: (by: 1 | -1, moved: boolean) => void;
  /** A finger is doing something other than tapping. */
  onBusy: () => void;
  size: number;
  onSize: (size: number) => void;
  /** Two fingers have come off. */
  onSized: () => void;
}

/** Pages that follow a finger, and two fingers that change the size of the text. */
export function usePageTouch(options: Options) {
  const latest = useRef(options);
  useLayoutEffect(() => {
    latest.current = options;
  });
  const { paged, area } = options;

  useEffect(() => {
    const el = area.current;
    if (!el) return;
    let from: { x: number; y: number; time: number } | null = null;
    let drag: { by: 1 | -1 | 0; open: boolean; x: number; trail: { x: number; time: number }[] } | null = null;
    let pinch: { apart: number; size: number; shown: number; at: number } | null = null;
    /** The page on its way to where it was let go to, and what to do once it's there. */
    let gliding: { animation: Animation; done: () => void } | null = null;

    /** Skips to the end of the last turn, so that the next one starts from there. */
    function arrive() {
      const now = gliding;
      gliding = null;
      if (!now) return;
      now.animation.onfinish = null;
      now.animation.cancel();
      now.done();
    }

    function place(x: number) {
      const sheet = latest.current.sheet.current;
      if (sheet) sheet.style.transform = x ? `translateX(${x}px)` : "";
    }

    function glide(to: number, done: () => void) {
      const sheet = latest.current.sheet.current;
      const x = drag?.x ?? 0;
      drag = null;
      if (!sheet) return done();
      place(to);
      const animation = sheet.animate([{ transform: `translateX(${x}px)` }, { transform: `translateX(${to}px)` }], {
        duration: 140 + 140 * Math.min(1, Math.abs(to - x) / latest.current.step),
        easing: EASE,
      });
      gliding = { animation, done };
      animation.onfinish = arrive;
    }

    const stay = () =>
      glide(0, () => {
        place(0);
        latest.current.onStay();
      });

    function release(turns: boolean) {
      if (!drag) return;
      const { by, open, trail } = drag;
      const last = trail.at(-1)!;
      const first = trail.find((t) => last.time - t.time <= RECENT) ?? last;
      // A finger that stopped before it let go isn't flicking.
      const still = performance.now() - last.time > RECENT;
      const speed = still || last.time === first.time ? 0 : (last.x - first.x) / (last.time - first.time);
      const { step } = latest.current;
      // Where there's no page the sheet only gives a little, so it goes by the finger.
      const turn = turns ? letGo(last.x, speed, step) : 0;
      if (turn === 0 || turn !== by) return stay();
      if (!open) {
        stay();
        return latest.current.onTurn(turn, false);
      }
      glide(-turn * step, () => {
        // The new page is drawn in its own place before the sheet goes back to it, so neither is seen to move.
        flushSync(() => latest.current.onTurn(turn, true));
        place(0);
      });
    }

    const selecting = () => !window.getSelection()?.isCollapsed;
    const apart = ({ touches: [a, b] }: TouchEvent) => Math.hypot(a!.clientX - b!.clientX, a!.clientY - b!.clientY);
    /** Someone who has zoomed the whole screen needs their fingers to move it. */
    const zoomed = () => (window.visualViewport?.scale ?? 1) > 1.01;

    function onStart(event: TouchEvent) {
      arrive();
      from = null;
      if (event.touches.length > 1) {
        if (drag) release(false);
        if (event.touches.length === 2 && !zoomed()) {
          const { size } = latest.current;
          pinch = { apart: Math.max(1, apart(event)), size, shown: size, at: 0 };
          latest.current.onBusy();
        }
        return;
      }
      const touch = event.touches[0]!;
      const beside = event.target instanceof Element && event.target.closest("[data-side], [data-grip]");
      if (!paged || beside || selecting() || zoomed()) return;
      from = { x: touch.clientX, y: touch.clientY, time: performance.now() };
    }

    function onMove(event: TouchEvent) {
      if (pinch) {
        // Otherwise the browser zooms the whole screen.
        if (event.cancelable) event.preventDefault();
        if (event.touches.length !== 2) return;
        const size = pinched(pinch.size, apart(event) / pinch.apart);
        const now = performance.now();
        if (size === pinch.shown || now - pinch.at < RESIZE) return;
        pinch.shown = size;
        pinch.at = now;
        latest.current.onSize(size);
        return;
      }
      const touch = event.touches[0];
      if (!from || !touch || event.touches.length > 1) return;
      // Holding a finger down selects a word, and moving it then selects more.
      if (selecting()) {
        from = null;
        if (drag) release(false);
        return;
      }
      const x = touch.clientX - from.x;
      const now = performance.now();
      if (!drag) {
        const way = heading(x, touch.clientY - from.y);
        if (way === null) return;
        if (way === "along" || now - from.time > RESTED) {
          from = null;
          return;
        }
        latest.current.onBusy();
        // Starts from here, or the page would jump by as much as it took to tell.
        from = { ...from, x: touch.clientX };
        drag = { by: 0, open: false, x: 0, trail: [{ x: 0, time: now }] };
        if (event.cancelable) event.preventDefault();
        // Which way it's going is known already.
        pull(x < 0 ? -1 : 1);
        return;
      }
      if (event.cancelable) event.preventDefault();
      pull(x);
      drag.trail.push({ x, time: now });
      if (drag.trail.length > 12) drag.trail.shift();
    }

    function pull(x: number) {
      if (!drag) return;
      const by = x < 0 ? 1 : x > 0 ? -1 : drag.by;
      if (by !== 0 && by !== drag.by) {
        drag.by = by;
        drag.open = latest.current.onPull(by);
      }
      if (!latest.current.follows) return;
      drag.x = pulled(x, drag.open);
      place(drag.x);
    }

    function onEnd(event: TouchEvent) {
      if (pinch) {
        if (event.touches.length < 2) {
          pinch = null;
          latest.current.onSized();
        }
        return;
      }
      from = null;
      if (!drag) return;
      if (latest.current.follows) return release(event.type === "touchend");
      const { x, time } = drag.trail.at(-1)!;
      const first = drag.trail[0]!;
      const turn =
        event.type === "touchend" ? letGo(x, (x - first.x) / Math.max(1, time - first.time), latest.current.step) : 0;
      drag = null;
      if (turn) latest.current.onTurn(turn, false);
      latest.current.onStay();
    }

    // Safari's own pinch.
    const onGesture = (event: Event) => {
      if (pinch) event.preventDefault();
    };

    el.addEventListener("touchstart", onStart, { passive: true });
    el.addEventListener("touchmove", onMove, { passive: false });
    el.addEventListener("touchend", onEnd);
    el.addEventListener("touchcancel", onEnd);
    el.addEventListener("gesturestart", onGesture);
    el.addEventListener("gesturechange", onGesture);
    return () => {
      if (gliding) gliding.animation.onfinish = null;
      el.removeEventListener("touchstart", onStart);
      el.removeEventListener("touchmove", onMove);
      el.removeEventListener("touchend", onEnd);
      el.removeEventListener("touchcancel", onEnd);
      el.removeEventListener("gesturestart", onGesture);
      el.removeEventListener("gesturechange", onGesture);
    };
  }, [area, paged]);
}
