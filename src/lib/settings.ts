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

/** Where Spring can be: anywhere, only in menus and beside boxes, or nowhere. */
export const COMPANY = ["always", "menus", "never"] as const;
export const SIDES = ["left", "right"] as const;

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
  /** Whether two pages are side by side, where there's room. */
  twoPages: boolean;
  /** Whether pages slide as they turn. */
  turnMotion: boolean;
  /** Whether there's a look back between chapters. Only pages have a place for it. */
  chapterPause: boolean;
  /** Whether the bars get out of the way while reading. */
  focus: boolean;
  /** The same on a phone, where they'd take up too much of the screen to leave there. */
  phoneFocus: boolean;
  /** How chapter numbers are written. */
  numbers: Numbers;
  /** What's behind the page. */
  theme: Theme;
  /** Whether that moves. */
  themeMotion: boolean;
  /** Where Spring keeps the reader company, and which side of the page he sits on. */
  spring: (typeof COMPANY)[number];
  springSide: (typeof SIDES)[number];
  /** How people and places are listed. */
  peopleOrder: Order;
  placeOrder: Order;
  /** How notes are listed. */
  noteOrder: NoteOrder;
  /** How books are listed. */
  bookOrder: BookOrder;
  /** Whether a new note is linked to the page it's written on. The last choice is kept. */
  linkNotes: boolean;
  /** Whether it's linked to the chapter. */
  linkChapters: boolean;
  /** How the notebook looks, and what it shows. */
  bookView: BookView;
  bookGroup: BookGroup;
  paper: Paper;
  noteFont: NoteFont;
  noteSize: NoteSize;
  showPassages: boolean;
  showTags: boolean;
  showPlaces: boolean;
  /** Whether what the guide knows is open on a character's or place's page. */
  knownOpen: boolean;
  /** Whether someone's connections are shown as a web, rather than a list. */
  linksAsWeb: boolean;
}

/** Notes are listed as their passages come in the book, or as the reader has arranged them. */
export const NOTE_ORDERS = ["book", "mine"] as const;
export type NoteOrder = (typeof NOTE_ORDERS)[number];

export const BOOK_VIEWS = ["list", "cards", "compact"] as const;
export type BookView = (typeof BOOK_VIEWS)[number];
/** What the notebook's notes are put together by. The last two are single lists. */
export const BOOK_GROUPS = ["chapter", "tag", "color", "newest", "mine"] as const;
export type BookGroup = (typeof BOOK_GROUPS)[number];
export const PAPERS = ["plain", "lined", "dots"] as const;
export type Paper = (typeof PAPERS)[number];
export const NOTE_FONTS = {
  figtree: { name: "Figtree", family: FONTS.figtree.family },
  literata: { name: "Literata", family: FONTS.literata.family },
  // Whichever handwriting the device has.
  hand: { name: "Handwritten", family: '"Segoe Print", "Bradley Hand", "Noteworthy", "Comic Sans MS", cursive' },
} as const;
export type NoteFont = keyof typeof NOTE_FONTS;
export const NOTE_SIZES = { small: 15, medium: 17, large: 20 } as const;
export type NoteSize = keyof typeof NOTE_SIZES;

/** Books are listed by when they were last read, by title, by author, or as the reader has arranged them. */
export const BOOK_ORDERS = ["recent", "title", "author", "mine"] as const;
export type BookOrder = (typeof BOOK_ORDERS)[number];

export const ORDERS: readonly Order[] = ["az", "mentioned", "recent", "met", "mine"];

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
  twoPages: false,
  turnMotion: true,
  chapterPause: true,
  focus: false,
  phoneFocus: true,
  numbers: "roman",
  theme: "leaves",
  themeMotion: true,
  spring: "always",
  springSide: "left",
  peopleOrder: "az",
  placeOrder: "az",
  noteOrder: "book",
  bookOrder: "recent",
  linkNotes: true,
  linkChapters: false,
  knownOpen: false,
  linksAsWeb: false,
  bookView: "list",
  bookGroup: "chapter",
  paper: "plain",
  noteFont: "figtree",
  noteSize: "medium",
  showPassages: true,
  showTags: true,
  showPlaces: true,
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
  const flag = (
    key:
      | "matchDevice"
      | "twoPages"
      | "turnMotion"
      | "chapterPause"
      | "focus"
      | "phoneFocus"
      | "linkNotes"
      | "linkChapters"
      | "knownOpen"
      | "linksAsWeb"
      | "showPassages"
      | "showTags"
      | "showPlaces",
  ) => one(key, [true, false]);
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
    twoPages: flag("twoPages"),
    turnMotion: flag("turnMotion"),
    chapterPause: flag("chapterPause"),
    focus: flag("focus"),
    phoneFocus: flag("phoneFocus"),
    numbers: one("numbers", NUMBERS),
    // There used to be only the leaves, which could be turned off.
    theme: value.theme === undefined && value.leaves === false ? "plain" : one("theme", THEMES),
    themeMotion:
      value.themeMotion === undefined && value.leafMotion === false ? false : one("themeMotion", [true, false]),
    spring: one("spring", COMPANY),
    springSide: one("springSide", SIDES),
    peopleOrder: one("peopleOrder", ORDERS),
    placeOrder: one("placeOrder", ORDERS),
    noteOrder: one("noteOrder", NOTE_ORDERS),
    bookOrder: one("bookOrder", BOOK_ORDERS),
    linkNotes: flag("linkNotes"),
    linkChapters: flag("linkChapters"),
    knownOpen: flag("knownOpen"),
    linksAsWeb: flag("linksAsWeb"),
    bookView: one("bookView", BOOK_VIEWS),
    bookGroup: one("bookGroup", BOOK_GROUPS),
    paper: one("paper", PAPERS),
    noteFont: one("noteFont", Object.keys(NOTE_FONTS) as NoteFont[]),
    noteSize: one("noteSize", Object.keys(NOTE_SIZES) as NoteSize[]),
    showPassages: flag("showPassages"),
    showTags: flag("showTags"),
    showPlaces: flag("showPlaces"),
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
