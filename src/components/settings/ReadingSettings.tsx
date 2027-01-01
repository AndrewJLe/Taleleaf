"use client";

import { type KeyboardEvent, type ReactNode, useRef, useState } from "react";
import { NUMBERS, type Numbers } from "@/lib/chapter-names";
import { DEFAULTS, type Font, FONTS, type Settings } from "@/lib/settings";
import { useNarrow } from "@/lib/use-narrow";
import { updateSettings, useSettings } from "@/lib/use-settings";
import { Choices, Slider, Switch } from "./fields";

const TABS = ["Text", "Spacing", "Page"] as const;
type Tab = (typeof TABS)[number];

const NUMBER_SAMPLES: Record<Numbers, string> = { roman: "I, II, III", digits: "1, 2, 3", words: "One, two" };

const letter = (size: string) => (
  <span aria-hidden className={`w-5 shrink-0 text-center font-serif ${size}`}>
    A
  </span>
);
const extra = (value: number) => (value ? `+${Math.round(value * 100)}%` : "Normal");

/** Everything about how a book looks and moves. It leaves the page in view, so changes show as you make them. */
export function ReadingSettings() {
  const [tab, setTab] = useState<Tab>("Text");
  const tabs = useRef<HTMLDivElement>(null);

  function onKeyDown(event: KeyboardEvent) {
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = (TABS.indexOf(tab) + step + TABS.length) % TABS.length;
    setTab(TABS[next]!);
    tabs.current?.querySelectorAll("button")[next]?.focus();
  }

  return (
    <>
      <button
        type="button"
        popoverTarget="reading-settings"
        aria-label="Text and page"
        title="Text and page"
        className="btn-quiet w-11 shrink-0 px-0 font-serif text-xl"
      >
        Aa
      </button>
      <div
        id="reading-settings"
        popover="auto"
        role="dialog"
        aria-label="Text and page"
        className="fixed inset-auto top-16 right-6 m-0 w-88 rounded-xl border border-line bg-panel text-ink shadow-xl max-sm:inset-x-0 max-sm:top-auto max-sm:bottom-0 max-sm:w-full max-sm:max-w-none max-sm:rounded-b-none max-sm:border-x-0 max-sm:border-b-0"
      >
        <h2 className="px-5 pt-3.5 text-lg font-semibold">Text and page</h2>
        <div ref={tabs} role="tablist" onKeyDown={onKeyDown} className="flex border-b border-line px-3">
          {TABS.map((name) => (
            <button
              key={name}
              type="button"
              role="tab"
              id={`tab-${name}`}
              aria-selected={name === tab}
              aria-controls="reading-settings-tab"
              tabIndex={name === tab ? 0 : -1}
              onClick={() => setTab(name)}
              className={`-mb-px min-h-12 flex-1 border-b-3 font-semibold -outline-offset-3 ${
                name === tab ? "border-leaf" : "border-transparent text-muted hover:text-ink"
              }`}
            >
              {name}
            </button>
          ))}
        </div>
        <div
          id="reading-settings-tab"
          role="tabpanel"
          aria-labelledby={`tab-${tab}`}
          className="max-h-[min(30rem,calc(100dvh-9rem))] overflow-y-auto overscroll-contain p-5 max-sm:h-[20.5rem] max-sm:max-h-[55dvh]"
        >
          {PANELS[tab]()}
        </div>
      </div>
    </>
  );
}

const PANELS: Record<Tab, () => ReactNode> = {
  Text: () => <TextPanel />,
  Spacing: () => <SpacingPanel />,
  Page: () => <PagePanel />,
};

function TextPanel() {
  const { font, align } = useSettings();
  return (
    <div className="space-y-5">
      <Slider
        scale="size"
        label="Text size"
        say={(size) => `${size}`}
        ends={[letter("text-sm"), letter("text-3xl leading-none")]}
      />
      <Choices
        legend="Font"
        name="font"
        value={font}
        columns="grid-cols-2"
        choices={(Object.keys(FONTS) as Font[]).map((id) => ({
          value: id,
          label: (
            // OpenDyslexic is much wider than the others.
            <span className={id === "dyslexic" ? "text-xs" : ""} style={{ fontFamily: FONTS[id].family }}>
              {FONTS[id].name}
            </span>
          ),
        }))}
        onChange={(next) => updateSettings({ font: next })}
      />
      <Choices
        legend="Alignment"
        name="align"
        value={align}
        choices={[
          { value: "left", label: <Lines widths={[18, 12, 16, 10]} name="Left" /> },
          { value: "justify", label: <Lines widths={[18, 18, 18, 10]} name="Justified" /> },
        ]}
        onChange={(next) => updateSettings({ align: next })}
      />
      <Reset only={["size", "font", "align"]} />
    </div>
  );
}

function Lines({ widths, name }: { widths: number[]; name: string }) {
  return (
    <>
      <svg width="18" height="16" viewBox="0 0 18 16" aria-hidden>
        {widths.map((width, i) => (
          <rect key={i} y={i * 4.5 + 0.5} width={width} height="1.7" rx="0.85" fill="currentColor" />
        ))}
      </svg>
      {name}
    </>
  );
}

function SpacingPanel() {
  return (
    <div className="space-y-3">
      <Slider scale="lineSpacing" label="Lines" say={(v) => v.toFixed(2)} />
      <Slider scale="paragraphSpacing" label="Paragraphs" say={(v) => (v ? v.toFixed(1) : "None")} />
      <Slider scale="wordSpacing" label="Words" say={extra} />
      <Slider scale="letterSpacing" label="Letters" say={extra} />
      <Reset only={["lineSpacing", "paragraphSpacing", "wordSpacing", "letterSpacing"]} />
    </div>
  );
}

function PagePanel() {
  const { layout, twoPages, turnMotion, chapterPause, focus, phoneFocus, numbers } = useSettings();
  const phone = useNarrow(640);
  const paged = layout === "pages";
  return (
    <div className="space-y-5">
      <div>
        <Switch
          label="Continuous scrolling"
          on={!paged}
          onChange={(on) => updateSettings({ layout: on ? "scroll" : "pages" })}
        />
        {/* Never on a phone, which has no room for them. */}
        <div className="max-sm:hidden">
          <Switch
            label="Two pages side by side"
            on={paged && twoPages}
            disabled={!paged}
            onChange={(on) => updateSettings({ twoPages: on })}
          />
          {paged && twoPages && (
            <p className="pb-2 text-sm text-muted">Shows one when the window is too narrow for both.</p>
          )}
        </div>
        <Switch
          label="Page turn animation"
          on={paged && turnMotion}
          disabled={!paged}
          onChange={(on) => updateSettings({ turnMotion: on })}
        />
        <Switch
          label="Look back after each chapter"
          on={paged && chapterPause}
          disabled={!paged}
          onChange={(on) => updateSettings({ chapterPause: on })}
        />
        <Switch
          label="Focus mode"
          on={phone ? phoneFocus : focus}
          onChange={(on) => updateSettings(phone ? { phoneFocus: on } : { focus: on })}
        />
        <p className="text-sm text-muted">
          Hides the bars as you read. <span className="pointer-coarse:hidden">Click</span>
          <span className="hidden pointer-coarse:inline">Tap</span> the page to bring them back.
        </p>
      </div>
      {/* Text always fills a phone's screen. */}
      <div className="max-sm:hidden">
        <Slider
          scale="width"
          label="Page width"
          say={(v) => (v === DEFAULTS.width ? "Normal" : `${Math.round((v / DEFAULTS.width) * 100)}%`)}
        />
        <Reset only={["width"]} />
      </div>
      <Choices
        legend="Chapter numbers"
        name="numbers"
        value={numbers}
        choices={NUMBERS.map((value) => ({ value, label: <span className="text-sm">{NUMBER_SAMPLES[value]}</span> }))}
        onChange={(next) => updateSettings({ numbers: next })}
      />
    </div>
  );
}

/** Puts one tab's settings back. There only when something has changed. */
function Reset({ only }: { only: (keyof Settings)[] }) {
  const settings = useSettings();
  if (only.every((key) => settings[key] === DEFAULTS[key])) return null;
  return (
    <button
      type="button"
      className="min-h-11 font-semibold text-leaf hover:underline"
      onClick={() => updateSettings(Object.fromEntries(only.map((key) => [key, DEFAULTS[key]])))}
    >
      Back to normal
    </button>
  );
}
