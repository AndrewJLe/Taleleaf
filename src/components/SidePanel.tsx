"use client";

import { createContext, type ReactNode, useContext, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { CrossIcon } from "./icons";

export type Tab = "guide" | "ask" | "notes" | "search";
const NAMES: Record<Tab, string> = { guide: "Guide", ask: "Ask", notes: "Notes", search: "Search" };
const TABS = Object.keys(NAMES) as Tab[];

const Corner = createContext<HTMLElement | null>(null);

/** Puts something beside the panel's name, from anywhere inside that part of it. */
export function PanelActions({ children }: { children: ReactNode }) {
  const corner = useContext(Corner);
  return corner && createPortal(children, corner);
}

interface Props {
  tab: Tab | null;
  onClose: () => void;
  content: Record<Tab, ReactNode>;
}

/** The panel beside the page. Every part stays loaded, so nothing in it is lost by looking at another. */
export function SidePanel({ tab, onClose, content }: Props) {
  const [corners, setCorners] = useState<Partial<Record<Tab, HTMLElement | null>>>({});
  const refs = useMemo(
    () =>
      Object.fromEntries(
        TABS.map((id) => [id, (el: HTMLElement | null) => setCorners((now) => ({ ...now, [id]: el }))]),
      ) as Record<Tab, (el: HTMLElement | null) => void>,
    [],
  );
  return (
    <aside
      aria-label={tab ? NAMES[tab] : undefined}
      hidden={!tab}
      className="absolute inset-x-0 top-15.25 bottom-0 z-10 flex flex-col bg-panel max-sm:bottom-14 [[hidden]]:hidden lg:static lg:w-[380px] lg:shrink-0 lg:border-l lg:border-line"
    >
      <div className="flex min-h-14 items-center gap-1 pr-2.5 pl-5">
        <h2 className="flex-1 font-serif text-[21px] font-semibold">{tab && NAMES[tab]}</h2>
        {TABS.map((id) => (
          <span key={id} hidden={id !== tab} className="flex items-center gap-1 [[hidden]]:hidden" ref={refs[id]} />
        ))}
        <button aria-label="Close" title="Close" className="btn-icon" onClick={onClose}>
          <CrossIcon />
        </button>
      </div>
      {TABS.map((id) => (
        <div key={id} hidden={id !== tab} className="min-h-0 flex-1 overflow-y-auto px-5 pt-1 pb-4">
          <Corner value={corners[id] ?? null}>{content[id]}</Corner>
        </div>
      ))}
    </aside>
  );
}
