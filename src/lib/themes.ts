import { hueName } from "./color-names";
import { ALL_COLORS, type Color, COLORS, OLD_SHADES, PLAIN } from "./colors";
import { db } from "./db";
import { LONGEST } from "./limits";
import { newId } from "./browser";
import { css, paint } from "./shade";
import { tagColor } from "./tag-color";
import type { HighlightTheme, Ink, NoteTag, Shade, Tag } from "./types";

/**
 * Highlight themes. A highlight keeps the id of its colour, so it follows that colour when it's
 * changed, and stays as it is when the book gets another theme. That's also why a colour or a theme that's been
 * deleted is only hidden.
 */

export const USUAL = "classic";
/** More than this and they no longer fit in the highlight menu. */
export const MOST_INKS = 8;

const capital = (word: string) => word[0]!.toUpperCase() + word.slice(1);

const made = (id: string, name: string, inks: [string, Shade][]): HighlightTheme => ({
  id,
  name,
  inks: inks.map(([name, shade]) => ({ id: `${id}.${name.toLowerCase()}`, name, shade })),
  changedAt: 0,
});

const FOREST = made("forest", "TaleLeaf Forest", [
  ["Fern", [154, 42, 82]],
  ["Moss", [74, 52, 77]],
  ["Birch", [60, 0, 100]],
  ["Bark", [28, 42, 74]],
  ["Night", [160, 24, 17]],
]);
const FALL = made("fall", "Fall", [
  ["Orange", [28, 95, 79]],
  ["Red", [6, 76, 77]],
  ["Yellow", [46, 92, 73]],
  ["Brown", [26, 40, 68]],
  ["Plum", [345, 36, 38]],
]);

/** The colours from before there were themes. */
function classic(tags: Tag[]): HighlightTheme {
  const inks = ALL_COLORS.map((id): Ink => {
    const tag = tags.find((t) => t.id === id);
    const on = tag?.on ?? (COLORS as readonly string[]).includes(id);
    return { id, name: capital(id), ...(!on && { gone: true }) };
  });
  return { id: USUAL, name: "Classic", inks, changedAt: 0 };
}

const builtIn = (tags: Tag[]) => [FOREST, classic(tags), FALL];
const BUILT_IN = ["forest", USUAL, "fall"];
/** The themes that TaleLeaf comes with can be changed and put back, but not deleted. */
export const isBuiltIn = (id: string) => BUILT_IN.includes(id);

/** Every theme, even deleted ones: those TaleLeaf comes with, then the reader's own, oldest first. */
export function allThemes(saved: HighlightTheme[], tags: Tag[] = []): HighlightTheme[] {
  const own = saved.filter((t) => !isBuiltIn(t.id)).sort((a, b) => (a.id < b.id ? -1 : 1));
  return [...builtIn(tags).map((t) => saved.find((s) => s.id === t.id) ?? t), ...own];
}

export const inksOf = (theme: HighlightTheme) => theme.inks.filter((i) => !i.gone);

/** The theme a book uses: its own, or else the reader's usual one. One that's been deleted doesn't count. */
export function themeFor(themes: HighlightTheme[], book?: string, usual?: string): HighlightTheme {
  const find = (id?: string) => themes.find((t) => t.id === id && !t.gone);
  return find(book) ?? find(usual) ?? find(USUAL)!;
}

/** What a colour is called. One that a theme came with goes by its own name for as long as it looks the same. */
export function labelIn(themes: HighlightTheme[], color: Color): string {
  const ink = themes.flatMap((t) => t.inks).find((i) => i.id === color);
  const first = [...FOREST.inks, ...FALL.inks].find((i) => i.id === color);
  if (first && (!ink?.shade || ink.shade.join() === first.shade!.join())) return first.name;
  return ink?.shade ? hueName(ink.shade) : capital(color.split(".").at(-1) ?? color);
}

/** Ids can come from another device, and end up in a style sheet. */
const SAFE = /^[\w.-]{1,80}$/;

/** What makes `data-color` work for every colour that isn't in globals.css, tags' colours too. */
export function themeStyles(themes: HighlightTheme[], tags: NoteTag[] = []): string {
  const colors = [
    ...themes.flatMap((t) => t.inks),
    ...tags.map(({ id, shade }): Pick<Ink, "id" | "shade"> => ({ id: tagColor(id), shade })),
  ];
  const rules = (night: boolean) =>
    colors.flatMap(({ id, shade }) => {
      if (!shade || !SAFE.test(id) || !shade.every(Number.isFinite)) return [];
      const { mark, line, ink, ring } = paint(shade, night);
      const edge = ring ? `--mark-ring:0 0 0 1px ${css(line)};` : "";
      const look = `--mark:${css(mark)};--mark-line:${css(line)};--mark-ink:${ink};${edge}`;
      return `${night ? '[data-mode="dark"] ' : ""}[data-color="${id}"]{${look}}`;
    });
  return [...rules(false), ...rules(true)].join("\n");
}

/** Changes a theme as it is now, in case it has just been changed in another way. */
async function edit(theme: HighlightTheme, change: (now: HighlightTheme) => HighlightTheme): Promise<void> {
  await db.transaction("rw", db.themes, async () => {
    await db.themes.put({ ...change((await db.themes.get(theme.id)) ?? theme), changedAt: Date.now() });
  });
}

export const renameTheme = (theme: HighlightTheme, name: string) =>
  edit(theme, (now) => ({ ...now, name: name.trim().slice(0, LONGEST.theme) || now.name }));

export const changeInk = (theme: HighlightTheme, id: Color, change: Pick<Ink, "shade" | "gone">) =>
  edit(theme, (now) => ({ ...now, inks: now.inks.map((ink) => (ink.id === id ? { ...ink, ...change } : ink)) }));

/** Adds a colour well away from the last one. */
export async function addInk(theme: HighlightTheme): Promise<Color> {
  const id = `${theme.id}.${newId().slice(0, 8)}`;
  await edit(theme, (now) => {
    const last = inksOf(now).findLast((i) => i.shade)?.shade ?? [0, 70, 84];
    const shade: Shade = [(last[0] + 70) % 360, 70, 84];
    return { ...now, inks: [...now.inks, { id, name: "New color", shade }] };
  });
  return id;
}

/** The shade to start from when someone changes a colour. */
export const shadeOf = (ink: Ink): Shade => ink.shade ?? OLD_SHADES[ink.id] ?? OLD_SHADES[PLAIN]!;

/** Makes a theme with the same colours as another, for changing. */
export async function copyTheme(theme: HighlightTheme, name: string): Promise<string> {
  // Ids that start with the time keep the themes in the order they were made.
  const id = `t${Date.now().toString(36)}${newId().slice(0, 6)}`;
  const inks = inksOf(theme).map((ink, i) => ({ id: `${id}.${i}`, name: ink.name, shade: shadeOf(ink) }));
  await db.themes.put({ id, name, inks, changedAt: Date.now() });
  return id;
}

export const deleteTheme = (theme: HighlightTheme) => edit(theme, (now) => ({ ...now, gone: true }));
export const undeleteTheme = (theme: HighlightTheme) => edit(theme, ({ gone: _, ...now }) => now);

/** Puts one of TaleLeaf's own themes back as it was. Colours that were added to it stay on the highlights they're on. */
export async function resetTheme(theme: HighlightTheme): Promise<void> {
  const first = builtIn([]).find((t) => t.id === theme.id);
  if (!first) return;
  await edit(theme, ({ inks }) => {
    const added = inks.filter((i) => !first.inks.some((f) => f.id === i.id));
    return { ...first, inks: [...first.inks, ...added.map((i) => ({ ...i, gone: true as const }))] };
  });
}

/** Everything about highlight colours that the editor can change. */
export interface ThemesNow {
  themes: HighlightTheme[];
  book?: string;
  usual?: string;
}

export const themesNow = async (bookId: string | null): Promise<ThemesNow> => ({
  themes: await db.themes.toArray(),
  book: bookId ? (await db.books.get(bookId))?.theme : undefined,
  usual: (await db.profile.get("me"))?.theme,
});

/** Puts highlight colours back to how they were. A theme made since then is only hidden, in case it's been used. */
export async function restoreThemes(bookId: string | null, before: ThemesNow): Promise<void> {
  const changedAt = Date.now();
  await db.transaction("rw", db.themes, db.books, db.profile, async () => {
    for (const now of await db.themes.toArray()) {
      const was = before.themes.find((t) => t.id === now.id);
      if (JSON.stringify(was) === JSON.stringify(now)) continue;
      if (was) await db.themes.put({ ...was, changedAt });
      else if (isBuiltIn(now.id)) await db.themes.delete(now.id);
      else await db.themes.put({ ...now, gone: true, changedAt });
    }
    for (const was of before.themes) if (!(await db.themes.get(was.id))) await db.themes.put({ ...was, changedAt });
    if (bookId) await db.books.update(bookId, { theme: before.book });
    if (await db.profile.get("me")) await db.profile.update("me", { theme: before.usual, changedAt });
  });
}
