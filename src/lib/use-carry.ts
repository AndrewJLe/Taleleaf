import { type MouseEvent, type PointerEvent, useEffect, useRef, useState } from "react";
import { scrollerOf } from "./use-reorder";

/** How far the pointer has to go before it's carrying something, rather than clicking it. */
const SLACK = 6;
const EDGE = 48;
const SPEED = 10;

/** Where something would be put down: in a zone, before something else that's there, or at its end. */
export interface Spot {
  zone: string;
  before: string | null;
}

export interface Carried {
  id: string;
  /** Where the pointer is on screen. */
  x: number;
  y: number;
  spot: Spot | null;
}

/**
 * Carrying something from one place to another with a mouse, such as a book to a folder. Somewhere it can be put
 * has a `data-zone`, and anything there that it can go in front of has a `data-place`. Zones that are a grid
 * have `data-grid`. A finger scrolls the page instead, unless it starts on a handle with `touch` set, so there also
 * has to be another way to do the same.
 */
export function useCarry(onDrop: (id: string, spot: Spot) => void) {
  const [carried, setCarried] = useState<Carried | null>(null);
  const start = useRef<{ id: string; x: number; y: number; from: HTMLElement } | null>(null);
  const [pressing, setPressing] = useState(false);
  /** Set while the click that ends a drag still has to be ignored. */
  const dropped = useRef(false);
  const now = useRef<Carried | null>(null);
  const act = useRef(onDrop);
  useEffect(() => {
    act.current = onDrop;
  });

  useEffect(() => {
    if (!pressing) return;
    let frame = 0;
    // Words the pointer passes over would otherwise be selected.
    const { classList } = document.documentElement;
    classList.add("carrying");
    const show = (next: Carried | null) => {
      now.current = next;
      setCarried(next);
    };
    const move = (x: number, y: number) => {
      const from = start.current!;
      if (!now.current && Math.hypot(x - from.x, y - from.y) < SLACK) return;
      show({ id: from.id, x, y, spot: spotAt(x, y, from.id) });
    };
    const onMove = (e: globalThis.PointerEvent) => move(e.clientX, e.clientY);
    const tick = () => {
      const held = now.current;
      // Past the edge of the list it came from still scrolls that list.
      const home = scrollerOf(start.current?.from ?? null);
      const { left = 0, right = 0 } = home?.getBoundingClientRect() ?? {};
      const scroller =
        held && home && held.x > left && held.x < right
          ? home
          : held && scrollerOf(document.elementFromPoint(held.x, held.y) as HTMLElement | null, true);
      if (held && scroller) {
        const page = scroller === document.scrollingElement;
        const box = page ? { top: 0, bottom: window.innerHeight } : scroller.getBoundingClientRect();
        const by = held.y < box.top + EDGE ? -SPEED : held.y > box.bottom - EDGE ? SPEED : 0;
        const from = scroller.scrollTop;
        if (by) scroller.scrollTop += by;
        if (scroller.scrollTop !== from) move(held.x, held.y);
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    const stop = (keep: boolean) => {
      const held = now.current;
      if (held) {
        dropped.current = true;
        setTimeout(() => (dropped.current = false), 50);
        if (keep && held.spot) act.current(held.id, held.spot);
      }
      start.current = null;
      show(null);
      setPressing(false);
    };
    const drop = () => stop(true);
    const cancel = () => stop(false);
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== "Escape" || !now.current) return;
      e.stopPropagation();
      cancel();
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", drop);
    window.addEventListener("pointercancel", cancel);
    window.addEventListener("keydown", onKey, { capture: true });
    return () => {
      classList.remove("carrying");
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", drop);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("keydown", onKey, { capture: true });
    };
  }, [pressing]);

  return {
    carried,
    /** What something needs to be carried by any part of it. */
    hold: (id: string, { touch = false } = {}) => ({
      onPointerDown: (e: PointerEvent<HTMLElement>) => {
        const button = e.target instanceof Element && e.target.closest("[data-still]");
        if (e.button !== 0 || button || (e.pointerType !== "mouse" && !touch)) return;
        start.current = { id, x: e.clientX, y: e.clientY, from: e.currentTarget };
        setPressing(true);
      },
      // The browser would otherwise carry a picture or a link of its own.
      onDragStart: (e: { preventDefault: () => void }) => e.preventDefault(),
      onClickCapture: (e: MouseEvent) => {
        if (!dropped.current) return;
        e.preventDefault();
        e.stopPropagation();
      },
    }),
  };
}

function spotAt(x: number, y: number, id: string): Spot | null {
  const zone = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-zone]");
  if (!zone) return null;
  const places = [...zone.querySelectorAll<HTMLElement>("[data-place]")].filter((el) => el.dataset.place !== id);
  const grid = zone.dataset.grid !== undefined;
  const after = places.find((el) => {
    const { top, bottom, left, right } = el.getBoundingClientRect();
    if (!grid) return y < (top + bottom) / 2;
    // The rest of its own row, or any row further down.
    return y < top || (y < bottom && x < (left + right) / 2);
  });
  return { zone: zone.dataset.zone!, before: after?.dataset.place ?? null };
}
