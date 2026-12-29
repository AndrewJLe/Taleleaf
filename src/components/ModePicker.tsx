"use client";

import type { ReactNode } from "react";
import { MODES, type Mode } from "@/lib/settings";
import { chooseMode, useMode } from "@/lib/use-settings";

export const MODE_NAMES: Record<Mode, string> = { light: "Light", yellow: "Yellow", sunset: "Sunset", dark: "Dark" };

/** A high sun, a low one, a setting one and the moon, each in its mode's own colour. */
const ICONS: Record<Mode, ReactNode> = {
  light: (
    <>
      <circle cx="12" cy="12" r="4.6" fill="#fff" stroke="#7f8f87" />
      <path
        d="M12 2.6v2.3M12 19.1v2.3M2.6 12h2.3M19.1 12h2.3M5.35 5.35L7 7M17 17l1.65 1.65M18.65 5.35L17 7M7 17l-1.65 1.65"
        stroke="#7f8f87"
      />
    </>
  ),
  yellow: (
    <>
      <circle cx="12" cy="10.6" r="5" fill="#f7d25f" stroke="#94783a" />
      <path d="M3.2 19.4h17.6M12 1.6v1.6M4.4 4.6l1.2 1.2M19.6 4.6l-1.2 1.2M1.8 11h1.6M20.6 11h1.6" stroke="#94783a" />
    </>
  ),
  sunset: (
    <>
      <path d="M6.2 15.8a5.8 5.8 0 0 1 11.6 0z" fill="#ee7f63" stroke="#a0533c" />
      <path d="M2.6 15.8h18.8M6.6 19.6h10.8M12 5v2M4.7 8.3l1.4 1.3M19.3 8.3l-1.4 1.3" stroke="#a0533c" />
    </>
  ),
  dark: (
    <>
      <path d="M20 14.4A8.4 8.4 0 0 1 9.6 4a8.4 8.4 0 1 0 10.4 10.4z" fill="#22384a" stroke="#7b93a3" />
    </>
  ),
};

export function ModeIcon({ mode }: { mode: Mode }) {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      strokeWidth="1.55"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {ICONS[mode]}
    </svg>
  );
}

/** The four reading modes in a row, for the front page. */
export function ModePicker() {
  const current = useMode();
  return (
    <fieldset className="flex gap-0.5 rounded-full bg-(--lk-pill) p-[3px]">
      <legend className="sr-only">Reading mode</legend>
      {MODES.map((mode) => (
        <label
          key={mode}
          title={MODE_NAMES[mode]}
          className="grid size-9 cursor-pointer place-items-center rounded-full transition-colors duration-300 has-checked:bg-(--lk-chip) has-focus-visible:outline-3 has-focus-visible:outline-[#e0a100] sm:size-[42px]"
        >
          <input
            type="radio"
            name="scene-mode"
            className="sr-only"
            checked={mode === current}
            onChange={() => chooseMode(mode)}
          />
          <span className="sr-only">{MODE_NAMES[mode]}</span>
          <ModeIcon mode={mode} />
        </label>
      ))}
    </fieldset>
  );
}
