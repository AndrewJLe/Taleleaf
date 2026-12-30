import { NUMBERS, type Numbers } from "./chapter-names";
import type { Order } from "./story";

export const MODES = ["light", "yellow", "sunset", "dark"] as const;
export type Mode = (typeof MODES)[number];

/** What's behind the page: branches and falling leaves, a village by a lake, or nothing. More can be added here. */
export const THEMES = ["leaves", "village", "plain"] as const;
export type Theme = (typeof THEMES)[number];

/** Fonts to read in. Each is only downloaded once it's shown. */
export const FONTS = {
  literata: { name: "Literata", family: '"Literata Variable", Georgia, serif' },
  lora: { name: "Lora", family: '"Lora Variable", Georgia, serif' },
  merriweather: { name: "Merriweather", family: '"Merriweather Variable", Georgia, serif' },
  figtree: { name: "Figtree", family: '"Figtree Variable", system-ui, sans-serif' },
  atkinson: { name: "Atkinson", family: '"Atkinson Hyperlegible Next Variable", system-ui, sans-serif' },
  dyslexic: { name: "OpenDyslexic", family: "OpenDyslexic, system-ui, sans-serif" },
} as const;
export type Font = keyof typeof FONTS;

export const ALIGNMENTS = ["left", "justify"] as const;
export const LAYOUTS = ["pages", "scroll"] as const;

/** Settings on a sliding scale. Sizes are in pixels, line spacing in lines, and the rest in widths of the text size. */
export const SCALES = {
  size: { least: 14, most: 36, step: 1 },
  lineSpacing: { least: 1.2, most: 2.4, step: 0.05 },
  paragraphSpacing: { least: 0, most: 2.4, step: 0.1 },
  wordSpacing: { least: 0, most: 0.6, step: 0.03 },
  letterSpacing: { least: 0, most: 0.15, step: 0.01 },
  /** How wide the text gets, in pixels, where there's room. */
  width: { least: 480, most: 1200, step: 20 },
} as const;
export type Scale = keyof typeof SCALES;

export interface Settings extends Record<Scale, number> {
  mode: Mode;
  /** Whether to go dark when the device does. */
  matchDevice: boolean;
  font: Font;
  align: (typeof ALIGNMENTS)[number];
  /** One page at a time, or one long scroll. */
  layout: (typeof LAYOUTS)[number];
  /** Whether pages slide as they turn. */
  turnMotion: boolean;
  /** Whether the bars get out of the way while reading. */
  focus: boolean;
  /** How chapter numbers are written. */
  numbers: Numbers;
  /** What's behind the page. */
  theme: Theme;
  /** Whether that moves. */
  themeMotion: boolean;
  /** How people and places are listed. */
  peopleOrder: Order;
  placeOrder: Order;
  /** How notes are listed. */
  noteOrder: NoteOrder;
}

/** Notes are listed as their passages come in the book, or as the reader has arranged them. */
export const NOTE_ORDERS = ["book", "mine"] as const;
export type NoteOrder = (typeof NOTE_ORDERS)[number];

export const ORDERS: readonly Order[] = ["az", "mentioned", "recent", "met"];

export const DEFAULTS: Settings = {
  mode: "light",
  matchDevice: false,
  font: "literata",
  size: 20,
  align: "left",
  lineSpacing: 1.65,
  paragraphSpacing: 0.9,
  wordSpacing: 0,
  letterSpacing: 0,
  width: 640,
  layout: "pages",
  turnMotion: true,
  focus: false,
  numbers: "roman",
  theme: "leaves",
  themeMotion: true,
  peopleOrder: "az",
  placeOrder: "az",
  noteOrder: "book",
};

/** Text size used to be saved as a step from 0 to 5. */
const OLD_SIZES = [16, 18, 20, 22, 25, 29];

export const SETTINGS_KEY = "taleleaf:settings";

/** Reads saved settings, falling back to the default for anything missing or damaged. */
export function parseSettings(saved: string | null): Settings {
  let value: Record<string, unknown> = {};
  try {
    value = (JSON.parse(saved ?? "{}") as typeof value | null) ?? {};
  } catch {
    // Damaged settings are replaced the next time one is changed.
  }
  const one = <K extends keyof Settings>(key: K, choices: readonly Settings[K][]) =>
    choices.find((choice) => choice === value[key]) ?? DEFAULTS[key];
  const flag = (key: "matchDevice" | "turnMotion" | "focus") => one(key, [true, false]);
  const scale = (key: Scale, given = value[key]) => {
    const { least, most } = SCALES[key];
    return typeof given === "number" && given >= least && given <= most ? given : DEFAULTS[key];
  };
  return {
    mode: one("mode", MODES),
    matchDevice: flag("matchDevice"),
    font: one("font", Object.keys(FONTS) as Font[]),
    size: scale("size", value.size ?? OLD_SIZES[value.textSize as number]),
    align: one("align", ALIGNMENTS),
    lineSpacing: scale("lineSpacing"),
    paragraphSpacing: scale("paragraphSpacing"),
    wordSpacing: scale("wordSpacing"),
    letterSpacing: scale("letterSpacing"),
    width: scale("width"),
    layout: one("layout", LAYOUTS),
    turnMotion: flag("turnMotion"),
    focus: flag("focus"),
    numbers: one("numbers", NUMBERS),
    // There used to be only the leaves, which could be turned off.
    theme: value.theme === undefined && value.leaves === false ? "plain" : one("theme", THEMES),
    themeMotion:
      value.themeMotion === undefined && value.leafMotion === false ? false : one("themeMotion", [true, false]),
    peopleOrder: one("peopleOrder", ORDERS),
    placeOrder: one("placeOrder", ORDERS),
    noteOrder: one("noteOrder", NOTE_ORDERS),
  };
}

/** The mode to show, given whether the device is dark. */
export function modeFor({ mode, matchDevice }: Pick<Settings, "mode" | "matchDevice">, dark: boolean): Mode {
  if (!matchDevice) return mode;
  if (dark) return "dark";
  return mode === "dark" ? "light" : mode;
}

/** What to change when someone picks a mode. One that goes against the device stops matching it. */
export function pickMode({ matchDevice }: Pick<Settings, "matchDevice">, mode: Mode, dark: boolean) {
  return { mode, matchDevice: matchDevice && (mode === "dark") === dark };
}

export const DEVICE_DARK = "(prefers-color-scheme: dark)";

/** Runs before the page is first drawn, so a dark page never flashes white and the wrong background never shows. */
export const SETTINGS_SCRIPT = `try{var s=JSON.parse(localStorage.getItem(${JSON.stringify(SETTINGS_KEY)}))||{},h=document.documentElement;m=${JSON.stringify(MODES)}.includes(s.mode)?s.mode:"${DEFAULTS.mode}";if(s.matchDevice===true)m=matchMedia("${DEVICE_DARK}").matches?"dark":m==="dark"?"light":m;h.dataset.mode=m;h.dataset.theme=${JSON.stringify(THEMES)}.includes(s.theme)?s.theme:s.leaves===false?"plain":"${DEFAULTS.theme}";if((s.themeMotion??s.leafMotion)===false)h.dataset.themeMotion="off"}catch(e){}`;
