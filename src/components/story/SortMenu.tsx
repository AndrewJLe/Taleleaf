"use client";

import { useId, useRef } from "react";
import { ORDERS } from "@/lib/settings";
import type { Order } from "@/lib/story";
import { Chevron } from "./parts";

const NAMES: Record<Order, string> = { most: "Most important", recent: "Seen lately", az: "A to Z", met: "Order met" };

export function SortMenu({ order, onChange }: { order: Order; onChange: (order: Order) => void }) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  return (
    <>
      <button
        ref={button}
        type="button"
        popoverTarget={id}
        aria-label={`Sort: ${NAMES[order]}`}
        className="btn-soft shrink-0 px-3.5"
      >
        {NAMES[order]}
        <Chevron />
      </button>
      <div
        ref={menu}
        id={id}
        popover="auto"
        onBeforeToggle={() => {
          const { bottom, right } = button.current!.getBoundingClientRect();
          menu.current!.style.top = `${bottom + 8}px`;
          menu.current!.style.right = `${document.documentElement.clientWidth - right}px`;
        }}
        className="story-menu fixed inset-auto m-0 w-56 rounded-xl border border-line bg-panel p-1.5 text-ink shadow-xl"
      >
        {ORDERS.map((key) => (
          <button
            key={key}
            type="button"
            aria-pressed={key === order}
            className="grid w-full grid-cols-[1.4rem_1fr] rounded-lg px-3 py-2 text-left transition-colors hover:bg-tint"
            onClick={() => {
              onChange(key);
              menu.current?.hidePopover();
            }}
          >
            <span aria-hidden className="font-semibold text-leaf">
              {key === order && "✓"}
            </span>
            <span className="font-semibold">{NAMES[key]}</span>
          </button>
        ))}
      </div>
    </>
  );
}
