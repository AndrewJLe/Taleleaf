export const MODES = ["light", "yellow", "sunset", "dark"] as const;
export type Mode = (typeof MODES)[number];

/** Reading text sizes, in pixels. */
export const TEXT_SIZES = [16, 18, 20, 22, 25, 29] as const;

export interface Settings {
  mode: Mode;
  /** An index into TEXT_SIZES. */
  textSize: number;
}

export const DEFAULTS: Settings = { mode: "light", textSize: 2 };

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
    textSize:
      typeof value.textSize === "number" && value.textSize in TEXT_SIZES ? value.textSize : DEFAULTS.textSize,
  };
}

/** Runs before the page is first drawn, so a dark page never flashes white. */
export const MODE_SCRIPT = `try{var m=JSON.parse(localStorage.getItem(${JSON.stringify(SETTINGS_KEY)})).mode;if(${JSON.stringify(MODES)}.includes(m))document.documentElement.dataset.mode=m}catch(e){}`;
