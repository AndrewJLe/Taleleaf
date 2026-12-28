"use client";

import { useAccount } from "@/lib/account";
import { useConnection } from "@/lib/ai/connection";
import { NUMBERS, type Numbers } from "@/lib/chapter-names";
import { MODES, TEXT_SIZES } from "@/lib/settings";
import { updateSettings, useSettings } from "@/lib/use-settings";
import { openAccount, SyncStatus } from "./AccountSettings";
import { openAiSettings } from "./AiSettings";
import { MODE_NAMES } from "./ModePicker";

const SAMPLES: Record<Numbers, string> = { roman: "I, II, III", digits: "1, 2, 3", words: "One, two" };

interface SwitchProps {
  label: string;
  on: boolean;
  disabled?: boolean;
  onChange: (on: boolean) => void;
}

function Switch({ label, on, disabled = false, onChange }: SwitchProps) {
  return (
    <label className={`flex min-h-11 items-center justify-between gap-3 ${disabled ? "text-muted" : "cursor-pointer"}`}>
      {label}
      <input
        type="checkbox"
        role="switch"
        checked={on}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="peer sr-only"
      />
      <span
        aria-hidden
        className="h-6 w-10 rounded-full bg-edge p-0.5 transition-colors peer-checked:bg-leaf peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#e0a100] peer-disabled:opacity-50 *:block *:size-5 *:rounded-full *:bg-panel *:transition-transform peer-checked:*:translate-x-4"
      >
        <span />
      </span>
    </label>
  );
}

/** The cog and its panel. The library leaves out what only changes an open book. */
export function SettingsMenu({ reading = false }: { reading?: boolean }) {
  const settings = useSettings();
  const ai = useConnection();
  const account = useAccount();

  return (
    <>
      <button type="button" popoverTarget="settings" aria-label="Settings" className="btn-quiet w-11 shrink-0 px-0">
        <svg
          width="22"
          height="22"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinejoin="round"
          aria-hidden
        >
          <circle cx="12" cy="12" r="3.2" />
          <path
            d="M10.3 2.8h3.4l.5 2.7 1.9.8 2.3-1.6 2.4 2.4-1.6 2.3.8 1.9 2.7.5v3.4l-2.7.5-.8 1.9 1.6 2.3-2.4 2.4-2.3-1.6-1.9.8-.5 2.7h-3.4l-.5-2.7-1.9-.8-2.3 1.6-2.4-2.4 1.6-2.3-.8-1.9-2.7-.5v-3.4l2.7-.5.8-1.9-1.6-2.3 2.4-2.4 2.3 1.6 1.9-.8z"
            transform="translate(1.1 1.1) scale(.91)"
          />
        </svg>
      </button>
      <div
        id="settings"
        popover="auto"
        className="fixed inset-auto top-16 right-4 m-0 max-h-[calc(100dvh-5rem)] w-80 max-w-[calc(100vw-2rem)] overflow-y-auto rounded-xl border border-line bg-panel p-5 text-ink shadow-xl sm:right-6"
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
                <span className="text-sm">{MODE_NAMES[mode]}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="mt-5">
          <legend className="mb-1 font-semibold">Background</legend>
          <Switch label="Leaves" on={settings.leaves} onChange={(leaves) => updateSettings({ leaves })} />
          <Switch
            label="Leaf animation"
            on={settings.leaves && settings.leafMotion}
            disabled={!settings.leaves}
            onChange={(leafMotion) => updateSettings({ leafMotion })}
          />
        </fieldset>

        {reading && (
          <fieldset className="mt-4">
            <legend className="mb-3 font-semibold">Chapter numbers</legend>
            <div className="grid grid-cols-3 gap-2">
              {NUMBERS.map((numbers) => (
                <label
                  key={numbers}
                  className="flex min-h-11 cursor-pointer items-center justify-center rounded-lg border-2 border-edge px-1 text-sm has-checked:border-leaf has-checked:ring-1 has-checked:ring-leaf has-focus-visible:outline-3 has-focus-visible:outline-offset-4 has-focus-visible:outline-[#e0a100]"
                >
                  <input
                    type="radio"
                    name="numbers"
                    checked={settings.numbers === numbers}
                    onChange={() => updateSettings({ numbers })}
                    className="sr-only"
                  />
                  {SAMPLES[numbers]}
                </label>
              ))}
            </div>
          </fieldset>
        )}

        {reading && (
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

        <div className="mt-5 flex items-center justify-between gap-3 border-t border-line pt-4">
          <span>
            <span className="block font-semibold">AI</span>
            <span className="text-sm text-muted">{ai ? `${ai.name} is connected` : "Not connected"}</span>
          </span>
          <button
            type="button"
            popoverTarget="settings"
            popoverTargetAction="hide"
            className="btn-plain px-4"
            onClick={openAiSettings}
          >
            {ai ? "Change" : "Connect"}
          </button>
        </div>

        {account.status !== "off" && (
          <div className="mt-4 flex items-center justify-between gap-3 border-t border-line pt-4">
            <span className="min-w-0">
              <span className="block font-semibold">Account</span>
              <span className="block truncate text-sm text-muted">
                {account.status === "in" ? <SyncStatus account={account} /> : "Not signed in"}
              </span>
            </span>
            <button
              type="button"
              popoverTarget="settings"
              popoverTargetAction="hide"
              className="btn-plain shrink-0 px-4"
              onClick={openAccount}
            >
              {account.status === "in" ? "Manage" : "Sign in"}
            </button>
          </div>
        )}
      </div>
    </>
  );
}
