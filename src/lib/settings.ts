import { NUMBERS, type Numbers } from "./chapter-names";

export const MODES = ["light", "yellow", "sunset", "dark"] as const;
export type Mode = (typeof MODES)[number];

/** Reading text sizes, in pixels. */
export const TEXT_SIZES = [16, 18, 20, 22, 25, 29] as const;

export interface Settings {
  mode: Mode;
  /** An index into TEXT_SIZES. */
  textSize: number;
  /** How chapter numbers are written. */
  numbers: Numbers;
  /** Whether branches show at the edges of pages. */
  leaves: boolean;
  /** Whether those branches sway and let leaves fall. */
  leafMotion: boolean;
}

export const DEFAULTS: Settings = { mode: "light", textSize: 2, numbers: "roman", leaves: true, leafMotion: true };

export const SETTINGS_KEY = "taleleaf:settings";

/** Reads saved settings, falling back to the default for anything missing or damaged. */
export function parseSettings(saved: string | null): Settings {
  let value: Partial<Record<keyof Settings, unknown>> = {};
  try {
    value = (JSON.parse(saved ?? "{}") as typeof value | null) ?? {};
  } catch {
    // Damaged settings are replaced the next time one is changed.
  }
  return {
    mode: MODES.find((mode) => mode === value.mode) ?? DEFAULTS.mode,
    textSize: typeof value.textSize === "number" && value.textSize in TEXT_SIZES ? value.textSize : DEFAULTS.textSize,
    numbers: NUMBERS.find((numbers) => numbers === value.numbers) ?? DEFAULTS.numbers,
    leaves: typeof value.leaves === "boolean" ? value.leaves : DEFAULTS.leaves,
    leafMotion: typeof value.leafMotion === "boolean" ? value.leafMotion : DEFAULTS.leafMotion,
  };
}

/** Runs before the page is first drawn, so a dark page never flashes white and leaves never flash by. */
export const SETTINGS_SCRIPT = `try{var s=JSON.parse(localStorage.getItem(${JSON.stringify(SETTINGS_KEY)}))||{},h=document.documentElement;if(${JSON.stringify(MODES)}.includes(s.mode))h.dataset.mode=s.mode;if(s.leaves===false)h.dataset.leaves="off";if(s.leafMotion===false)h.dataset.leafMotion="off"}catch(e){}`;
