import type { ReactNode } from "react";
import { BackArrow } from "./story/parts";

/** Says which part of TaleLeaf this is, under the menu, with its tabs and the way back to the page. */
export function ModuleBar<T extends string>({
  icon,
  name,
  tabs,
  tab,
  onTab,
  onClose,
  children,
}: {
  icon: ReactNode;
  name: string;
  tabs: { id: T; label: string }[];
  tab: T;
  onTab: (tab: T) => void;
  onClose: () => void;
  /** Beside the way back. */
  children?: ReactNode;
}) {
  return (
    <div className="z-10 grid shrink-0 grid-cols-[1fr_auto] items-center gap-x-3 border-b border-line bg-panel px-4 py-1.5 md:min-h-15 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] md:px-[clamp(1.5rem,7.8vw,6.25rem)] print:hidden">
      <h2 className="flex min-w-0 items-center gap-2.5 font-serif text-[23px] leading-tight font-semibold">
        <span className="text-leaf" aria-hidden>
          {icon}
        </span>
        <span className="truncate">{name}</span>
      </h2>
      <nav
        aria-label={name}
        className="flex rounded-xl border border-line p-[3px] max-md:col-span-2 max-md:row-start-2 max-md:mt-1.5 max-md:mb-1 max-md:*:flex-1"
      >
        {tabs.map(({ id, label }) => (
          <button
            key={id}
            aria-current={id === tab ? "page" : undefined}
            onClick={() => onTab(id)}
            className={`min-h-9 rounded-[9px] px-4 font-semibold whitespace-nowrap transition-colors max-md:min-h-10 max-md:px-2 max-[23rem]:px-1 ${
              id === tab ? "bg-note text-leaf-strong" : "text-muted hover:bg-shell hover:text-ink"
            }`}
          >
            {label}
          </button>
        ))}
      </nav>
      <div className="flex min-w-0 items-center gap-2 justify-self-end">
        {children}
        <button className="btn-soft min-h-10 shrink-0 px-3.5" onClick={onClose}>
          <BackArrow />
          <span className="max-lg:hidden">Back to the page</span>
          <span className="lg:hidden">Page</span>
        </button>
      </div>
    </div>
  );
}
