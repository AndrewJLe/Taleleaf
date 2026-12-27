"use client";

import { MODES, type Mode, TEXT_SIZES } from "@/lib/settings";
import { updateSettings, useSettings } from "@/lib/use-settings";

const NAMES: Record<Mode, string> = { light: "Light", yellow: "Yellow", sunset: "Sunset", dark: "Dark" };

/** The "Aa" button and its panel. The library leaves out text size, which only changes book text. */
export function DisplaySettings({ textSize = false }: { textSize?: boolean }) {
  const settings = useSettings();

  return (
    <>
      <button
        type="button"
        popoverTarget="display-settings"
        aria-label={textSize ? "Reading mode and text size" : "Reading mode"}
        className="btn-plain w-12 shrink-0 px-0 font-serif text-lg"
      >
        Aa
      </button>
      <div
        id="display-settings"
        popover="auto"
        className="fixed inset-auto top-16 right-4 m-0 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-line bg-panel p-5 text-ink shadow-xl sm:right-6"
      >
        <fieldset>
          <legend className="mb-3 font-semibold">Reading mode</legend>
          <div className="grid grid-cols-4 gap-2">
            {MODES.map((mode) => (
              <label
                key={mode}
                data-mode={mode}
                className="flex cursor-pointer flex-col items-center rounded-lg border-2 border-edge bg-page py-2.5 text-ink has-checked:border-leaf has-checked:ring-2 has-checked:ring-leaf has-focus-visible:outline-3 has-focus-visible:outline-offset-4 has-focus-visible:outline-[#e0a100]"
              >
                <input
                  type="radio"
                  name="mode"
                  value={mode}
                  checked={settings.mode === mode}
                  onChange={() => updateSettings({ mode })}
                  className="sr-only"
                />
                <span className="font-serif text-xl" aria-hidden>
                  Aa
                </span>
                <span className="text-sm">{NAMES[mode]}</span>
              </label>
            ))}
          </div>
        </fieldset>

        {textSize && (
          <div className="mt-5 flex items-center justify-between">
            <span className="font-semibold">Text size</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label="Smaller text"
                disabled={settings.textSize === 0}
                onClick={() => updateSettings({ textSize: settings.textSize - 1 })}
                className="btn-plain w-12 px-0 font-serif text-base"
              >
                A
              </button>
              <span className="w-12 text-center text-sm text-muted" aria-live="polite">
                {settings.textSize + 1} of {TEXT_SIZES.length}
              </span>
              <button
                type="button"
                aria-label="Larger text"
                disabled={settings.textSize === TEXT_SIZES.length - 1}
                onClick={() => updateSettings({ textSize: settings.textSize + 1 })}
                className="btn-plain w-12 px-0 font-serif text-2xl"
              >
                A
              </button>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
