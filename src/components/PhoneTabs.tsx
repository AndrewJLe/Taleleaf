import type { ReactNode } from "react";
import type { Tab } from "./SidePanel";

type Shown = Exclude<Tab, "search"> | "world";
const SHOWN: { id: Shown; label: string }[] = [
  { id: "guide", label: "Guide" },
  { id: "world", label: "Story world" },
  { id: "ask", label: "Ask" },
  { id: "notes", label: "Notes" },
];

const ICONS: Record<Shown, ReactNode> = {
  // An open book.
  guide: (
    <path d="M12 6.5C10 5 7 4.5 3.5 4.8v13.4C7 17.9 10 18.4 12 20c2-1.6 5-2.1 8.5-1.8V4.8C17 4.5 14 5 12 6.5zm0 0V20" />
  ),
  // Two people.
  world: (
    <path d="M12.3 8.5a3.3 3.3 0 1 1-6.6 0 3.3 3.3 0 0 1 6.6 0zM3.5 19c0-3.3 2.4-5.3 5.5-5.3s5.5 2 5.5 5.3M15.5 5.600a3.2 3.2 0 0 1 0 5.8M17 14.2c2.2.6 3.5 2.3 3.5 4.8" />
  ),
  // A speech bubble.
  ask: <path d="M4 5.5h16v11h-8.5L7 20v-3.5H4zM8 9.5h8M8 12.5h5" />,
  // A pencil.
  notes: <path d="M4.5 19.5l1-4.5L16 4.5l3.5 3.5L9 18.5zM13.5 7l3.5 3.5" />,
};

/** The guide, questions and notes, along the bottom of a phone where a thumb can reach them. */
export function PhoneTabs({
  tab,
  onTab,
  onWorld,
  className = "",
}: {
  tab: Tab | null;
  onTab: (tab: Tab | null) => void;
  /** Opens the pages about characters, places and the story. */
  onWorld: () => void;
  className?: string;
}) {
  return (
    <nav
      aria-label="Guide, story world, questions and notes"
      className={`flex h-14 shrink-0 border-t border-line bg-panel sm:hidden ${className}`}
    >
      {SHOWN.map(({ id, label }) => (
        <button
          key={id}
          aria-expanded={id === tab}
          onClick={() => (id === "world" ? onWorld() : onTab(id === tab ? null : id))}
          className={`flex flex-1 flex-col items-center justify-center gap-0.5 text-sm font-semibold ${id === tab ? "text-leaf" : "text-muted"}`}
        >
          <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden
          >
            {ICONS[id]}
          </svg>
          {label}
        </button>
      ))}
    </nav>
  );
}
