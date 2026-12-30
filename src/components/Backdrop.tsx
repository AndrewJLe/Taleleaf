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
}

/** Whatever the reader has chosen to have behind the page. The parent needs `relative isolate`. */
export function Backdrop({ sheet = true, ...leaves }: Props) {
  const { theme, themeMotion } = useSettings();
  if (theme === "leaves") return <Leaves {...leaves} />;
  if (theme === "plain") return null;
  return (
    <div className="backdrop" aria-hidden>
      <div className="backdrop-view">
        <Lakeside column={sheet ? leaves.column + SHEET : leaves.column + PANEL} still={!themeMotion} />
      </div>
      {sheet && <div className="backdrop-sheet" style={{ maxWidth: leaves.column + SHEET }} />}
    </div>
  );
}

/** How much wider the sheet is than the words. */
const SHEET = 44;
/** The pages with panels are wider than the column the leaves keep out of. */
const PANEL = 240;
