"use client";

import type { CSSProperties } from "react";
import { BRANCH_LEFT, BRANCH_RIGHT, SHAPES } from "@/art/leaves";
import { useSettings } from "@/lib/use-settings";
import "./leaves.css";

export interface LeavesProps {
  /** How wide the page's own column is. Leaves stay out of it, except on narrow screens. */
  column: number;
  /** Fainter, beside a book, so the words stay the brightest thing there. */
  quiet?: boolean;
  /** Shows the branch in the top corner in full on narrow screens, for pages with room there. */
  corner?: boolean;
  /** Shows them whichever theme has been chosen. */
  always?: boolean;
}

/** Where each falls, as a share of the free space on that side. */
const FALLING = [
  { side: "left", at: 0.3, size: 62, shape: 2, tone: "p", delay: 0 },
  { side: "right", at: 0.42, size: 54, shape: 0, tone: "r", delay: -13 },
  { side: "left", at: 0.62, size: 44, shape: 4, tone: "q", delay: -24 },
];

/** Branches at both sides of a page. The parent needs `relative isolate`. */
export function Leaves({ column, quiet = false, corner = false, always = false }: LeavesProps) {
  // The page also hides them before this runs. See SETTINGS_SCRIPT.
  const { theme } = useSettings();
  if (theme !== "leaves" && !always) return null;
  return (
    <div
      className="leaves"
      aria-hidden
      data-always={always || undefined}
      data-corner={corner || undefined}
      data-quiet={quiet || undefined}
      style={{ "--leaf-column": `${column}px` } as CSSProperties}
    >
      <svg width="0" height="0" className="absolute" dangerouslySetInnerHTML={{ __html: SHAPES }} />
      <div className="leaf-spray leaf-left">
        <div className="leaf-sway">
          <svg viewBox="0 0 470 470" dangerouslySetInnerHTML={{ __html: BRANCH_LEFT }} />
        </div>
      </div>
      <div className="leaf-spray leaf-right">
        <div className="leaf-sway">
          <svg id="leaf-branch" viewBox="0 0 470 470" dangerouslySetInnerHTML={{ __html: BRANCH_RIGHT }} />
        </div>
      </div>
      {FALLING.map(({ side, at, size, shape, tone, delay }) => (
        <div
          key={delay}
          className="leaf-fall"
          style={{ [side]: `calc(var(--free) * ${at} - ${size / 2}px)`, animationDelay: `${delay}s` }}
        >
          <div>
            <div>
              <svg width={size} height={size} viewBox="-62 -108 124 134">
                <use href={`#leaf-lf${shape}`} className={`leaf-t${tone}`} />
              </svg>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
