import { type ReactNode, useId } from "react";
import { MODES, SCALES, type Scale } from "@/lib/settings";
import { chooseMode, updateSettings, useMode, useSettings } from "@/lib/use-settings";
import { MODE_NAMES } from "../ModePicker";

const FOCUS = "has-focus-visible:outline-3 has-focus-visible:outline-offset-4 has-focus-visible:outline-[#e0a100]";

interface SwitchProps {
  label: string;
  on: boolean;
  disabled?: boolean;
  onChange: (on: boolean) => void;
}

export function Switch({ label, on, disabled = false, onChange }: SwitchProps) {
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
        className="h-6 w-10 shrink-0 rounded-full bg-edge p-0.5 transition-colors peer-checked:bg-leaf peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#e0a100] peer-disabled:opacity-50 *:block *:size-5 *:rounded-full *:bg-panel *:transition-transform peer-checked:*:translate-x-4"
      >
        <span />
      </span>
    </label>
  );
}

interface SliderProps {
  scale: Scale;
  label: string;
  /** Says a value in words. */
  say: (value: number) => string;
  /** What each end means, such as a small and a large letter. */
  ends?: [ReactNode, ReactNode];
}

export function Slider({ scale, label, say, ends }: SliderProps) {
  const value = useSettings()[scale];
  const { least, most, step } = SCALES[scale];
  return (
    <label className="block">
      <span className="flex justify-between gap-3">
        <span className="font-semibold">{label}</span>
        <span className="text-muted tabular-nums">{say(value)}</span>
      </span>
      <span className="flex items-center gap-3">
        {ends?.[0]}
        <input
          type="range"
          min={least}
          max={most}
          step={step}
          value={value}
          aria-valuetext={say(value)}
          onChange={(e) => updateSettings({ [scale]: Number(e.target.value) })}
          className="slider min-w-0 flex-1"
          style={{ "--filled": `${((value - least) / (most - least)) * 100}%` } as React.CSSProperties}
        />
        {ends?.[1]}
      </span>
    </label>
  );
}

interface ChoicesProps<T extends string> {
  legend: string;
  name: string;
  value: T;
  choices: { value: T; label: ReactNode }[];
  onChange: (value: T) => void;
  columns?: string;
}

/** A few options side by side, of which one is on. */
export function Choices<T extends string>({
  legend,
  name,
  value,
  choices,
  onChange,
  columns = "auto-cols-fr grid-flow-col",
}: ChoicesProps<T>) {
  return (
    <fieldset>
      <legend className="mb-2 font-semibold">{legend}</legend>
      <div className={`grid gap-2 ${columns}`}>
        {choices.map((choice) => (
          <label
            key={choice.value}
            className={`flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border-2 border-edge px-2 text-center has-checked:border-leaf has-checked:ring-1 has-checked:ring-leaf ${FOCUS}`}
          >
            <input
              type="radio"
              name={name}
              checked={choice.value === value}
              onChange={() => onChange(choice.value)}
              className="sr-only"
            />
            {choice.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function ModeField() {
  const current = useMode();
  const { matchDevice } = useSettings();
  // It can be on the page twice, and radio buttons with the same name would fight.
  const name = useId();
  return (
    <fieldset>
      <legend className="mb-2 font-semibold">Reading mode</legend>
      <div className="grid grid-cols-4 gap-2">
        {MODES.map((mode) => (
          <label
            key={mode}
            data-mode={mode}
            className={`flex cursor-pointer flex-col items-center rounded-lg border-2 border-edge bg-page py-2.5 text-ink has-checked:border-leaf has-checked:ring-2 has-checked:ring-leaf ${FOCUS}`}
          >
            <input
              type="radio"
              name={name}
              value={mode}
              checked={current === mode}
              onChange={() => chooseMode(mode)}
              className="sr-only"
            />
            <span className="font-serif text-xl" aria-hidden>
              Aa
            </span>
            <span className="text-sm">{MODE_NAMES[mode]}</span>
          </label>
        ))}
      </div>
      <div className="mt-1.5">
        <Switch
          label="Go dark when my device does"
          on={matchDevice}
          onChange={(on) => updateSettings({ matchDevice: on })}
        />
      </div>
    </fieldset>
  );
}

export function BackgroundField() {
  const { leaves, leafMotion } = useSettings();
  return (
    <fieldset>
      <legend className="mb-1 font-semibold">Background</legend>
      <Switch label="Leaves" on={leaves} onChange={(on) => updateSettings({ leaves: on })} />
      <Switch
        label="Leaf animation"
        on={leaves && leafMotion}
        disabled={!leaves}
        onChange={(on) => updateSettings({ leafMotion: on })}
      />
    </fieldset>
  );
}
