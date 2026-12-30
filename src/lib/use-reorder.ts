import { type KeyboardEvent, type PointerEvent, useEffect, useLayoutEffect, useRef, useState } from "react";

/** How close to the edge of the list's scroll something has to be dragged for it to scroll, and how fast it goes. */
const EDGE = 56;
const SPEED = 9;

interface Drag {
  id: string;
  /** How far down the item it was taken hold of. */
  grip: number;
  /** Where the pointer is on screen. */
  y: number;
}

/**
 * Dragging the items of a list into another order, or moving them with the arrow keys. Each item needs a
 * `data-item` with its id, right inside the list, which has to be positioned.
 */
export function useReorder<List extends HTMLElement = HTMLUListElement>(
  ids: string[],
  onMove: (ids: string[], moved: string) => void,
  /** Corrects an order that isn't allowed, such as one with a pinned note below others. */
  settle: (ids: string[]) => string[] = (ids) => ids,
) {
  const list = useRef<List>(null);
  const drag = useRef<Drag | null>(null);
  /** The order while something is being dragged. */
  const [order, setOrder] = useState<string[] | null>(null);
  const [lifted, setLifted] = useState<string | null>(null);
  const tops = useRef(new Map<string, number>());
  /** One just moved with the keys, whose handle keeps the focus. */
  const focus = useRef<string | null>(null);
  const shown = order ?? ids;

  const items = () => [...(list.current?.querySelectorAll<HTMLElement>(":scope > [data-item]") ?? [])];

  /** Keeps the dragged item under the pointer, and makes room for it where it is now. */
  function follow() {
    const held = drag.current;
    const el = held && items().find((item) => item.dataset.item === held.id);
    if (!held || !el || !list.current) return;
    const { top } = list.current.getBoundingClientRect();
    const most = list.current.offsetHeight - el.offsetHeight;
    const wanted = Math.max(0, Math.min(held.y - top - held.grip, most));
    el.style.transform = `translateY(${wanted - el.offsetTop}px)`;
    const others = items().filter((item) => item !== el);
    // Past the middle of a neighbour is past the neighbour.
    const at = others.filter((item) => {
      const middle = item.offsetTop + item.offsetHeight / 2;
      return item.offsetTop < el.offsetTop ? middle < wanted : middle < wanted + el.offsetHeight;
    }).length;
    const wish = others.map((item) => item.dataset.item!);
    wish.splice(at, 0, held.id);
    const next = settle(wish);
    if (next.some((id, i) => id !== shown[i])) setOrder(next);
  }

  // Everything that had to move slides to its new spot.
  useLayoutEffect(() => {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const before = tops.current;
    tops.current = new Map();
    for (const el of items()) {
      const id = el.dataset.item!;
      tops.current.set(id, el.offsetTop);
      const from = before.get(id);
      if (!lifted || id === lifted || calm || from === undefined || from === el.offsetTop) continue;
      el.animate([{ transform: `translateY(${from - el.offsetTop}px)` }, { transform: "none" }], {
        duration: 160,
        easing: "ease-out",
      });
    }
    if (drag.current) follow();
    if (focus.current) {
      items()
        .find((el) => el.dataset.item === focus.current)
        ?.querySelector<HTMLElement>("[data-grip]")
        ?.focus();
      focus.current = null;
    }
  }, [shown.join(), lifted]);

  const latest = useRef({ follow, shown, onMove });
  useEffect(() => {
    latest.current = { follow, shown, onMove };
  });

  useEffect(() => {
    if (!lifted) return;
    let frame = 0;
    const scroller = scrollerOf(list.current);
    const tick = () => {
      const held = drag.current;
      if (held && scroller) {
        const { top, bottom } = scroller.getBoundingClientRect();
        const by = held.y < top + EDGE ? -SPEED : held.y > bottom - EDGE ? SPEED : 0;
        const from = scroller.scrollTop;
        if (by) scroller.scrollTop += by;
        if (scroller.scrollTop !== from) latest.current.follow();
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);

    const onPointerMove = (e: globalThis.PointerEvent) => {
      if (!drag.current) return;
      drag.current.y = e.clientY;
      latest.current.follow();
    };
    const stop = (keep: boolean) => {
      const { id } = drag.current!;
      drag.current = null;
      for (const el of items()) el.style.transform = "";
      if (keep) latest.current.onMove(latest.current.shown, id);
      else setOrder(null);
      setLifted(null);
    };
    const drop = () => stop(true);
    const cancel = () => stop(false);
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      cancel();
    };
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", drop);
    window.addEventListener("pointercancel", cancel);
    window.addEventListener("keydown", onKey, { capture: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", drop);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("keydown", onKey, { capture: true });
    };
  }, [lifted]);

  // Once it's saved, the list comes back in the new order by itself.
  const key = ids.join();
  useEffect(() => {
    if (!drag.current) setOrder(null);
  }, [key]);

  return {
    list,
    /** The ids in the order to show them. */
    shown,
    /** The one being dragged. */
    lifted,
    /** What the handle of an item needs. */
    grip: (id: string) => ({
      "data-grip": true,
      onPointerDown: (e: PointerEvent) => {
        const el = e.currentTarget.closest<HTMLElement>("[data-item]");
        if (e.button !== 0 || !el) return;
        e.preventDefault();
        drag.current = { id, grip: e.clientY - el.getBoundingClientRect().top, y: e.clientY };
        setLifted(id);
      },
      onKeyDown: (e: KeyboardEvent) => {
        const by = { ArrowUp: -1, ArrowDown: 1 }[e.key];
        const at = shown.indexOf(id);
        if (!by || at + by < 0 || at + by >= shown.length) return;
        e.preventDefault();
        const wish = shown.filter((other) => other !== id);
        wish.splice(at + by, 0, id);
        const next = settle(wish);
        if (next.join() === shown.join()) return;
        focus.current = id;
        setOrder(next);
        onMove(next, id);
      },
    }),
  };
}

/** What scrolls when something in it is taken to its edge. `page` is for lists that can be right on the page. */
export function scrollerOf(el: HTMLElement | null, page = false): HTMLElement | null {
  for (let at = el?.parentElement ?? null; at; at = at.parentElement) {
    if (/auto|scroll/.test(getComputedStyle(at).overflowY)) return at;
  }
  return page ? (document.scrollingElement as HTMLElement | null) : null;
}
