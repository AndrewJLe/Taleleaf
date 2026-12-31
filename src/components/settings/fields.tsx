import { type ReactNode, useId } from "react";
import { MODES, SCALES, type Scale, type Theme, THEMES } from "@/lib/settings";
import { chooseMode, updateSettings, useMode, useSettings } from "@/lib/use-settings";
import { MODE_NAMES } from "../ModePicker";
import "../leaves.css";
import "./themes.css";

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

/** A little picture of each theme, in the colours of the reading mode. */
const THEME_LOOKS: Record<Theme, { name: string; picture: ReactNode }> = {
  leaves: {
    name: "Leaves",
    picture: (
      <g fill="var(--leaf-pa0)">
        <path
          d="M0 13C16 12 28 18 37 31M96 13C80 12 68 18 59 31"
          fill="none"
          stroke="var(--leaf-wood)"
          strokeWidth="1.4"
        />
        {[
          [11, 13, 62],
          [20, 16, 8],
          [27, 21, 70],
          [34, 28, 24],
          [6, 13, 100],
          [16, 15, -52],
        ].flatMap(([x, y, turn], i) =>
          [1, -1].map((side) => (
            <path
              key={`${i}${side}`}
              transform={`translate(${side > 0 ? x : 96 - x!} ${y}) scale(${side} 1) rotate(${turn})`}
              d="M0 0C3-6 10-6 15 0C10 5 4 5 0 0Z"
              opacity={i % 2 ? 0.75 : 1}
            />
          )),
        )}
      </g>
    ),
  },
  village: {
    name: "Village",
    picture: (
      <>
        <rect width="96" height="56" className="theme-sky" />
        <circle cx="17" cy="14" r="6" className="theme-sun" />
        <path d="M0 30C18 20 34 24 50 27S82 18 96 24V42H0Z" className="theme-hill" />
        <rect y="38" width="96" height="10" className="theme-lake" />
        <path d="M8 38v-7l5-4 5 4v7zM22 38v-6l4-3 4 3v6zM70 38v-6l5-4 5 4v6z" className="theme-house" />
        <path d="M58 38V24l4-10 4 10v14z" className="theme-house" />
        <path d="M7 31l6-5 6 5zM21 32l5-4 5 4zM69 32l6-5 6 5zM57 24l5-13 5 13z" className="theme-roof" />
        <path d="M0 47C24 42 40 49 58 47S84 43 96 46V56H0Z" className="theme-bank" />
      </>
    ),
  },
  plain: { name: "Plain", picture: null },
};

/** What's behind the page. */
export function ThemeField() {
  const { theme, themeMotion } = useSettings();
  const name = useId();
  return (
    <fieldset>
      <legend className="mb-2 font-semibold">Theme</legend>
      <div className="grid grid-cols-3 gap-2">
        {THEMES.map((id) => (
          <label
            key={id}
            className={`cursor-pointer overflow-hidden rounded-lg border-2 border-edge bg-page text-center has-checked:border-leaf has-checked:ring-2 has-checked:ring-leaf ${FOCUS}`}
          >
            <input
              type="radio"
              name={name}
              value={id}
              checked={theme === id}
              onChange={() => updateSettings({ theme: id })}
              className="sr-only"
            />
            <svg viewBox="0 0 96 56" className="block w-full border-b border-line" aria-hidden>
              {THEME_LOOKS[id].picture}
            </svg>
            <span className="block py-1.5 text-sm">{THEME_LOOKS[id].name}</span>
          </label>
        ))}
      </div>
      <div className="mt-1.5">
        <Switch
          label="Animation"
          on={theme !== "plain" && themeMotion}
          disabled={theme === "plain"}
          onChange={(on) => updateSettings({ themeMotion: on })}
        />
      </div>
    </fieldset>
  );
}

/** Where the leaf who lives in TaleLeaf can be. */
export function SpringField() {
  const { spring } = useSettings();
  return (
    <Choices
      legend="Spring, the little leaf"
      name={useId()}
      value={spring}
      choices={[
        { value: "always", label: "Always" },
        { value: "menus", label: "In menus" },
        { value: "never", label: "Never" },
      ]}
      onChange={(value) => updateSettings({ spring: value })}
    />
  );
}
