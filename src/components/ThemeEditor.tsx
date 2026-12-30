"use client";

import { askFirst } from "@/lib/ask-first";
import { useLiveQuery } from "dexie-react-hooks";
import { type CSSProperties, useEffect, useId, useRef, useState } from "react";
import { css, paint } from "@/lib/shade";
import {
  addInk,
  changeInk,
  copyTheme,
  deleteTheme,
  inksOf,
  isBuiltIn,
  labelIn,
  MOST_INKS,
  renameTheme,
  resetTheme,
  shadeOf,
  themeStyles,
  undeleteTheme,
  restoreThemes,
  type ThemesNow,
  themesNow,
} from "@/lib/themes";
import type { HighlightTheme, Shade } from "@/lib/types";
import { applyTheme, makeUsual, useThemes } from "@/lib/use-themes";
import { offerUndo } from "@/lib/undo";
import { useMode } from "@/lib/use-settings";
import { ColorWheel } from "./ColorWheel";
import { BinIcon, CrossIcon, PencilIcon, PlusIcon } from "./icons";

const OPEN = "taleleaf:themes";

const aboutTheme = (theme: HighlightTheme) => ({
  title: `Delete “${theme.name}”?`,
  body: "Highlights you’ve made in its colors keep them. Books that use it go back to your default theme.",
  yes: "Delete theme",
});

/** Opens the editor over whatever is showing. What opened it can go away meanwhile, such as a menu for selected words. */
export const openThemeEditor = (bookId: string | null) =>
  window.dispatchEvent(new CustomEvent(OPEN, { detail: bookId }));

/** Once on every page: the looks of all highlight colours, and the editor when it's open. */
export function ThemeEditorHost() {
  const [open, setOpen] = useState<{ bookId: string | null } | null>(null);
  const { all, labels } = useThemes();
  useEffect(() => {
    const show = (e: Event) => setOpen({ bookId: (e as CustomEvent<string | null>).detail });
    window.addEventListener(OPEN, show);
    return () => window.removeEventListener(OPEN, show);
  }, []);
  return (
    <>
      {/* Only colours and ids that themes.ts has checked. */}
      <style dangerouslySetInnerHTML={{ __html: themeStyles(all, labels) }} />
      {open && <ThemeEditor bookId={open.bookId} onClose={() => setOpen(null)} />}
    </>
  );
}

function ThemeEditor({ bookId, onClose }: { bookId: string | null; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const { all, theme: used, usual } = useThemes(bookId);
  const night = useMode() === "dark";
  const [picked, setPicked] = useState<string | null>(null);
  const [inkId, setInkId] = useState<string | null>(null);
  /** A colour being tried out on the wheel. */
  const [trying, setTrying] = useState<Shade | null>(null);
  const [deleted, setDeleted] = useState<HighlightTheme | null>(null);
  const themes = all.filter((t) => !t.gone);
  const theme = themes.find((t) => t.id === picked) ?? used;
  const inks = inksOf(theme);
  const ink = inks.find((i) => i.id === inkId) ?? inks[0]!;
  const own = !isBuiltIn(theme.id);

  useEffect(() => {
    const el = dialog.current;
    el?.showModal();
    el?.querySelector<HTMLElement>("[aria-pressed=true]")?.focus();
    return () => el?.close();
  }, []);
  useEffect(() => setTrying(null), [ink.id]);

  /** How everything was when this opened. Changes show on the page straight away, so cancelling puts it back. */
  const before = useRef<ThemesNow | null>(null);
  const now = useLiveQuery(() => themesNow(bookId), [bookId]);
  if (now && !before.current) before.current = now;
  const changed = !!now && JSON.stringify(now) !== JSON.stringify(before.current);
  const saving = useRef<Promise<unknown>>(Promise.resolve());
  const keep = (change: Promise<unknown>) => {
    saving.current = Promise.allSettled([saving.current, change]);
  };
  const restore = () => before.current && restoreThemes(bookId, before.current);
  /** Closing it some other way keeps the changes, and says so. */
  const leave = () => {
    if (changed) offerUndo("Your highlight colors were saved", restore);
    onClose();
  };

  const choose = (id: string) => {
    setPicked(id);
    setInkId(null);
  };
  const look = paint(trying ?? shadeOf(ink), night);
  const shown = trying || ink.shade;
  const sample: CSSProperties | undefined = shown && {
    background: css(look.mark),
    color: look.ink,
    boxShadow: `inset 0 -2px ${css(look.line)}${look.ring ? `, 0 0 0 1px ${css(look.line)}` : ""}`,
  };
  const names = new Set(themes.map((t) => t.name));

  return (
    <dialog
      ref={dialog}
      aria-labelledby={title}
      onCancel={(e) => {
        e.preventDefault();
        leave();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) leave();
      }}
      className="m-auto w-[1000px] max-w-[calc(100vw-1.5rem)] rounded-2xl bg-panel p-0 text-ink shadow-2xl backdrop:bg-black/50 max-md:max-w-[calc(100vw-1rem)]"
    >
      <div className="flex max-h-[calc(100dvh-2rem)] flex-col">
        <div className="min-h-0 flex-1 overflow-y-auto md:grid md:grid-cols-[245px_minmax(0,1fr)_270px]">
          <section className="border-line px-3 pt-5 pb-3 md:border-r md:bg-shell/55">
            <h2 id={title} className="px-3 text-lg font-semibold">
              Highlight themes
            </h2>
            <ul className="mt-2 flex gap-1 max-md:overflow-x-auto md:flex-col">
              {themes.map((t) => (
                <li key={t.id} className="reveal relative shrink-0">
                  <button
                    aria-pressed={t.id === theme.id}
                    className="block w-full rounded-[10px] px-3 py-2.5 text-left -outline-offset-3 hover:bg-shell aria-pressed:bg-note"
                    onClick={() => choose(t.id)}
                  >
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="truncate font-semibold">{t.name}</span>
                      {bookId && t.id === used.id && (
                        <span className={`text-sm whitespace-nowrap ${isBuiltIn(t.id) ? "" : "md:pr-7"}`}>In use</span>
                      )}
                    </span>
                    <span className="mt-1.5 flex" aria-hidden>
                      {inksOf(t).map((i) => (
                        <span
                          key={i.id}
                          data-color={i.id}
                          className="mark-dot -mr-1.5 size-6 rounded-full border-2 outline-2 outline-panel"
                        />
                      ))}
                    </span>
                  </button>
                  {!isBuiltIn(t.id) && (
                    <button
                      aria-label={`Delete ${t.name}`}
                      title="Delete this theme"
                      className="btn-icon on-hover absolute top-1 right-1 bg-panel/70 max-md:hidden"
                      onClick={async () => {
                        if (!(await askFirst(aboutTheme(t)))) return;
                        void deleteTheme(t);
                        setDeleted(t);
                        if (t.id === theme.id) choose(t.id === used.id ? usual.id : used.id);
                      }}
                    >
                      <BinIcon />
                    </button>
                  )}
                </li>
              ))}
            </ul>
            <button
              className="btn-text mx-1 mt-1 inline-flex min-h-11 items-center gap-2"
              onClick={async () => {
                let name = "My theme";
                for (let n = 2; names.has(name); n++) name = `My theme ${n}`;
                choose(await copyTheme(theme, name));
              }}
            >
              <PlusIcon />
              New theme
            </button>
          </section>

          <section className="px-4 pt-4 pb-4 md:px-6 md:pt-5">
            <label className="reveal flex items-center gap-1">
              <input
                key={`${theme.id}:${theme.name}`}
                aria-label="Theme name"
                defaultValue={theme.name}
                maxLength={40}
                className="-ml-2.5 h-11 min-w-0 flex-1 rounded-lg border border-transparent bg-transparent px-2.5 font-serif text-[22px] font-semibold hover:border-line focus:border-edge focus:bg-page"
                onBlur={(e) => {
                  if (e.target.value.trim() !== theme.name) keep(renameTheme(theme, e.target.value));
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") e.currentTarget.blur();
                }}
              />
              <span className="on-hover text-muted">
                <PencilIcon />
              </span>
            </label>
            <p className="mb-3 text-[15px] text-muted">
              Colors are only for looks. To say what a passage is, give it a tag.
            </p>
            <ul className="-ml-1 flex flex-wrap gap-2">
              {inks.map((i) => {
                const name = labelIn(all, i.id);
                return (
                  <li key={i.id} className="reveal relative">
                    <button
                      aria-label={`Change ${name.toLowerCase()}`}
                      aria-pressed={i.id === ink.id}
                      title={`${name}. Click to change it`}
                      className="grid size-15 place-items-center rounded-xl hover:bg-shell aria-pressed:bg-shell aria-pressed:inset-ring-2 aria-pressed:inset-ring-leaf"
                      onClick={() => setInkId(i.id)}
                    >
                      <span data-color={i.id} className="mark-dot size-9.5 rounded-full border-2" />
                    </button>
                    {inks.length > 1 && (
                      <button
                        aria-label={`Remove ${name.toLowerCase()}`}
                        title="Remove. Highlights you’ve made keep it"
                        className="on-hover absolute -top-1 -right-1 grid size-5.5 place-items-center rounded-full border border-edge bg-panel shadow-sm hover:border-danger hover:text-danger pointer-coarse:size-7"
                        onClick={() => void changeInk(theme, i.id, { gone: true })}
                      >
                        <CrossIcon size={10} />
                      </button>
                    )}
                  </li>
                );
              })}
              {inks.length < MOST_INKS && (
                <li>
                  <button
                    aria-label="Add a color"
                    title="Add a color"
                    className="grid size-15 place-items-center rounded-xl text-muted hover:bg-shell hover:text-leaf"
                    onClick={async () => setInkId(await addInk(theme))}
                  >
                    <span className="grid size-9.5 place-items-center rounded-full border-2 border-dashed border-edge">
                      <PlusIcon />
                    </span>
                  </button>
                </li>
              )}
            </ul>
            <div className="mt-1 flex flex-wrap items-center gap-x-5">
              {!own && theme.changedAt > 0 && (
                <button className="btn-text mx-0 min-h-11" onClick={() => void resetTheme(theme)}>
                  Put back the original
                </button>
              )}
              {own && (
                <button
                  className="btn-text mx-0 min-h-11 md:hidden"
                  onClick={async () => {
                    if (!(await askFirst(aboutTheme(theme)))) return;
                    void deleteTheme(theme);
                    setDeleted(theme);
                    choose(theme.id === used.id ? usual.id : used.id);
                  }}
                >
                  Delete theme
                </button>
              )}
            </div>
          </section>

          <section aria-label="Change this color" className="px-5 pt-2 pb-5 md:pt-6 md:pl-2">
            <ColorWheel
              key={ink.id}
              shade={shadeOf(ink)}
              onTry={setTrying}
              onPick={(shade) => void changeInk(theme, ink.id, { shade })}
            />
            <h3 className="mt-2 font-semibold">On the page</h3>
            <p className="mt-1.5 rounded-xl border border-line bg-page px-3.5 py-2.5 font-serif text-[17px] leading-[1.7]">
              She turned the page, and{" "}
              <span data-color={ink.id} className="marked box-decoration-clone py-0.5" style={sample}>
                there it was again.
              </span>
            </p>
          </section>
        </div>

        <footer className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-line px-5 py-3">
          {deleted ? (
            <p role="status">
              Deleted “{deleted.name}”.{" "}
              <button
                className="btn-text mx-0"
                onClick={() => {
                  void undeleteTheme(deleted);
                  choose(deleted.id);
                  setDeleted(null);
                }}
              >
                Undo
              </button>
            </p>
          ) : (
            <label
              className="flex min-h-11 cursor-pointer items-center gap-2.5"
              title="Books use it unless you choose another for them"
            >
              <input
                type="checkbox"
                className="size-5 accent-leaf"
                checked={usual.id === theme.id}
                disabled={usual.id === theme.id && theme.id === "classic"}
                onChange={(e) => void makeUsual(e.target.checked ? theme.id : "classic")}
              />
              Set as default
            </label>
          )}
          <span className="ml-auto flex flex-wrap gap-2.5">
            {bookId && theme.id !== used.id && (
              <button className="btn-soft" onClick={() => void applyTheme(bookId, theme.id)}>
                Use for this book
              </button>
            )}
            <button
              className="btn-plain"
              onClick={() => {
                // The theme's name saves as Cancel is pressed, so wait for that before putting it back.
                void saving.current.then(async () => {
                  const { current: was } = before;
                  if (was && JSON.stringify(await themesNow(bookId)) !== JSON.stringify(was)) await restore();
                });
                onClose();
              }}
            >
              Cancel
            </button>
            <button className="btn-main px-6" onClick={onClose}>
              Save
            </button>
          </span>
        </footer>
      </div>
    </dialog>
  );
}
