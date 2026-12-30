import type { ReactNode } from "react";

export type Tab = "guide" | "ask" | "notes" | "search";
export const TABS: { id: Tab; label: string }[] = [
  { id: "guide", label: "Guide" },
  { id: "ask", label: "Ask" },
  { id: "notes", label: "Notes" },
  { id: "search", label: "Search" },
];

interface Props {
  tab: Tab | null;
  onTab: (tab: Tab) => void;
  onClose: () => void;
  guide: ReactNode;
  ask: ReactNode;
  notes: ReactNode;
  search: ReactNode;
}

/** The panel beside the page. All tabs stay loaded, so a half-written note isn't lost. */
export function SidePanel({ tab, onTab, onClose, ...content }: Props) {
  return (
    <aside
      aria-label="Guide, questions, notes and search"
      hidden={!tab}
      className="absolute inset-0 z-10 flex flex-col bg-panel max-sm:bottom-14 [[hidden]]:hidden lg:static lg:w-[380px] lg:shrink-0 lg:border-l lg:border-line"
    >
      <div className="flex items-stretch justify-between border-b border-line pr-2 pl-5">
        {/* On a phone the tabs are along the bottom of the screen. */}
        <h2 className="flex min-h-14 items-center text-lg font-semibold sm:hidden">
          {TABS.find((t) => t.id === tab)?.label}
        </h2>
        <div className="flex gap-4.5 max-sm:hidden">
          {TABS.map(({ id, label }) => (
            <button
              key={id}
              aria-pressed={id === tab}
              onClick={() => onTab(id)}
              className={`-mb-px min-h-14 border-b-3 text-lg font-semibold ${
                id === tab ? "border-leaf" : "border-transparent text-muted hover:text-ink"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <button className="my-1.5 min-h-11 rounded-lg px-3 font-semibold text-leaf hover:underline" onClick={onClose}>
          Close
        </button>
      </div>
      {TABS.map(({ id }) => (
        <div key={id} hidden={id !== tab} className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {content[id]}
        </div>
      ))}
    </aside>
  );
}
