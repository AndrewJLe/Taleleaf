"use client";

import { type CSSProperties, type ReactNode, useEffect, useRef } from "react";
import { BANK, FIREFLIES, GRASS, SMOKE, STARS, VILLAGE } from "@/art/lakeside";
import { MODES, type Mode } from "@/lib/settings";
import { useSettings } from "@/lib/use-settings";
import { type Colour, declare, PALETTES } from "@/scene/colours";
import { type LakeScene, startLakeScene } from "@/scene/lake-scene";
import { glow, HORIZON, LAYOUTS, reach, resting, SUNS } from "@/scene/sun";
import "./lakeside.css";

/** Where the sun is before the scene starts, so that nothing jumps when it does. */
function firstSun(mode: Mode, width: number) {
  const look = SUNS[mode];
  const rest = resting(mode, width);
  const top =
    "px" in rest
      ? `var(--lk-lift) + ${rest.px}px`
      : "units" in rest
        ? `${rest.units} * var(--lk-u)`
        : `var(--lk-lift) + ${rest.down} * (${HORIZON} * var(--lk-u) - var(--lk-lift))`;
  const place = (size: number) =>
    `width:${size}px;height:${size}px;left:calc(${rest.x * 100}% - ${size / 2}px);top:calc(${top} - ${size / 2}px)`;
  const size = look.size * rest.scale;
  return `
[data-mode="${mode}"] .lk-sun{${place(size)};background:rgb(${look.rgb.join(" ")})}
[data-mode="${mode}"] .lk-glow{${place(size * reach(look) * 2)};background:${glow(look)}}`;
}
const firstSuns = (width: number) => MODES.map((mode) => firstSun(mode, width)).join("");

const STYLES = `${MODES.map((mode) => `[data-mode="${mode}"] .lk{${declare(PALETTES[mode])}}`).join("")}
.lk .lk-dark{${declare(PALETTES.dark)}}
${firstSuns(LAYOUTS.tablet)}
@container (max-width: ${LAYOUTS.tablet - 0.02}px){${firstSuns(LAYOUTS.phone)}}
@container (max-width: ${LAYOUTS.phone - 0.02}px){${firstSuns(0)}}`;

/** The page's own words, buttons and surfaces. */
const PAGE_COLOURS: Colour[] = [
  "ink",
  "muted",
  "brand",
  "panelMuted",
  "button",
  "onButton",
  "panel",
  "side",
  "page",
  "bank",
  "line",
  "pill",
  "chip",
  "note",
];
const live = (...colours: Colour[]) => ({ "data-live": colours.join(" ") });

/** One layer of the drawing, all sharing the same coordinates. */
function Layer({ art, className = "", ...rest }: { art: string; className?: string }) {
  return (
    <svg
      viewBox="0 0 1440 1240"
      className={`lk-layer ${className}`}
      dangerouslySetInnerHTML={{ __html: art }}
      {...rest}
    />
  );
}

/** The same scenery by day and by night, one over the other. Gradients are found by id, so night's need their own. */
function DayAndNight({ art }: { art: string }) {
  const night = art.replaceAll('id="lk-', 'id="lk-dark-').replaceAll("url(#lk-", "url(#lk-dark-");
  return (
    <>
      <Layer art={art} data-day />
      <Layer art={night} className="lk-dark" data-night />
    </>
  );
}

const CLOUD = "M18 44C2 44 2 26 18 26C18 12 40 8 48 20C56 4 88 4 92 22C108 14 126 24 120 36C132 38 130 44 122 44Z";
// Only at the sides. The sky behind the words stays clear.
const CLOUDS: (CSSProperties & Record<`--${string}`, string | number>)[] = [
  { "--top": "322px", "--width": 118, left: "1.5%", animationDelay: "-9s" },
  { "--top": "126px", "--width": 176, right: "3%", animationDelay: "-30s" },
  { "--top": "268px", "--width": 104, right: "13%", animationDelay: "-20s" },
];

/**
 * A village by a lake, with weather, wildlife and a sky for each reading mode. `children` sit in front
 * of it and `below` carries on from its near bank. Both take their colours from the scene, so that
 * they change with the light.
 */
export function Lakeside({ children, below }: { children: ReactNode; below: ReactNode }) {
  const { mode } = useSettings();
  const root = useRef<HTMLDivElement>(null);
  const front = useRef<HTMLDivElement>(null);
  const scene = useRef<LakeScene | null>(null);

  useEffect(() => {
    // The page already shows the saved mode, which React only learns a moment later.
    const shown = document.documentElement.dataset.mode as Mode;
    const calm = matchMedia("(prefers-reduced-motion: reduce)");
    const start = () => {
      scene.current?.stop();
      scene.current = startLakeScene(root.current!, document.documentElement.dataset.mode as Mode, calm.matches);
    };
    scene.current = startLakeScene(root.current!, shown, calm.matches);
    calm.addEventListener("change", start);

    // Rest once the sky and lake are scrolled out of sight.
    const watcher = new IntersectionObserver(([entry]) => {
      scene.current?.setVisible(entry!.isIntersecting);
      front.current?.toggleAttribute("data-still", !entry!.isIntersecting);
    });
    watcher.observe(root.current!.querySelector(".lk-air")!);
    return () => {
      watcher.disconnect();
      calm.removeEventListener("change", start);
      scene.current?.stop();
      scene.current = null;
    };
  }, []);

  useEffect(() => {
    scene.current?.go(document.documentElement.dataset.mode as Mode);
  }, [mode]);

  return (
    <div ref={root} className="lk">
      <style dangerouslySetInnerHTML={{ __html: STYLES }} />
      <div ref={front} className="lk-front">
        <div className="lk-stage" data-part="stage" aria-hidden>
          <div className="lk-sky" />
          <div className="lk-sky lk-dusk" data-part="dusk" />
          <div className="lk-sky lk-dark" data-night />
          <div className="lk-sky lk-dawn" data-part="dawn" />
          <Layer art={STARS} className="lk-stars" data-stars />
          <div className="lk-shooting-star" data-part="shooting-star" />
          <div className="lk-glow" data-part="glow" />
          <div className="lk-sun" data-part="sun" />
          <div {...live("cloud")}>
            {CLOUDS.map((style, i) => (
              <svg key={i} viewBox="0 0 134 50" className="lk-cloud" style={style}>
                <path d={CLOUD} />
              </svg>
            ))}
          </div>
          <DayAndNight art={VILLAGE} />
          <Layer art={SMOKE} {...live("puff")} />
          <div className="lk-water" data-day />
          <div className="lk-water lk-dark" data-night />
          <canvas className="lk-layer lk-lake" data-part="water" />
          <canvas className="lk-layer lk-air" data-part="air" />
          <svg
            viewBox="0 600 1440 260"
            className="lk-layer lk-reeds"
            dangerouslySetInnerHTML={{ __html: GRASS }}
            {...live("reed", "reed2", "rush")}
          />
          <DayAndNight art={BANK} />
          <div className="lk-dim" data-part="dim" />
          <Layer art={FIREFLIES} className="lk-stars" data-stars />
          <div className="lk-ground" data-day />
          <div className="lk-ground lk-dark" data-night />
        </div>
        <div className="lk-live relative" {...live(...PAGE_COLOURS)}>
          {children}
        </div>
        {/* The hill the page carries on from. */}
        <svg viewBox="0 0 1440 70" preserveAspectRatio="none" aria-hidden className="lk-edge" {...live("page")}>
          <path d="M0 40C220 6 420 0 660 26S1130 74 1440 22V70H0Z" />
        </svg>
      </div>
      <div className="lk-live relative -mt-0.5 bg-page" {...live(...PAGE_COLOURS)}>
        {below}
      </div>
    </div>
  );
}
