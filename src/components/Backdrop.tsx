"use client";

import dynamic from "next/dynamic";
import { useSettings } from "@/lib/use-settings";
import { Leaves, type LeavesProps } from "./Leaves";
import "./backdrop.css";

// Only fetched by people who choose it.
const Lakeside = dynamic(() => import("./Lakeside"), { ssr: false });

interface Props extends Omit<LeavesProps, "always"> {
  /** Lays the column on a sheet of paper where there's a picture behind it. Not needed if it has a panel of its own. */
  sheet?: boolean;
  /** Leaves the village out, where a VillageBand shows it instead. */
  banded?: boolean;
}

/** Whatever the reader has chosen to have behind the page. The parent needs `relative isolate`. */
export function Backdrop({ sheet = true, banded = false, ...leaves }: Props) {
  const { theme, themeMotion } = useSettings();
  if (theme === "leaves") return <Leaves {...leaves} />;
  if (theme === "plain" || banded) return null;
  return (
    <div className="backdrop" aria-hidden>
      <div className="backdrop-view">
        <Lakeside column={sheet ? leaves.column + SHEET : leaves.column + PANEL} still={!themeMotion} />
      </div>
      {sheet && <div className="backdrop-sheet" style={{ maxWidth: leaves.column + SHEET }} />}
    </div>
  );
}

/**
 * The village small enough to see all of, for a phone, where the page would cover it. It stands along the bottom of its
 * parent, and nothing in it moves, as it's so close to the words. The parent needs to be `relative`.
 */
export function VillageBand({ className = "" }: { className?: string }) {
  const { theme } = useSettings();
  if (theme !== "village") return null;
  return (
    <div className={`village-band ${className}`} aria-hidden>
      {/* Wider than any phone, so that the village stays in one piece. */}
      <Lakeside column={2000} still />
    </div>
  );
}

/** How much wider the sheet is than the words. */
const SHEET = 44;
/** The pages with panels are wider than the column the leaves keep out of. */
const PANEL = 240;
