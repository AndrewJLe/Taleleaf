"use client";

import { type CSSProperties, useEffect, useLayoutEffect, useRef } from "react";
import { BANK, FIREFLIES, GRASS, SMOKE, STARS, VILLAGE } from "@/art/lakeside";
import { MODES, type Mode } from "@/lib/settings";
import { useMode } from "@/lib/use-settings";
import { type Colour, declare, PALETTES } from "@/scene/colours";
import { type LakeScene, startLakeScene } from "@/scene/lake-scene";
import "./lakeside.css";

const STYLES = `${MODES.map((mode) => `[data-mode="${mode}"] .lk{${declare(PALETTES[mode])}}`).join("")}
.lk .lk-dark{${declare(PALETTES.dark)}}`;

const live = (...colours: Colour[]) => ({ "data-live": colours.join(" ") });

/** One layer of the drawing, all sharing the same coordinates. */
function Layer({ art, className = "", ...rest }: { art: string; className?: string; id?: string }) {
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
// Only at the sides, as the page covers the middle.
const CLOUDS: (CSSProperties & Record<`--${string}`, string | number>)[] = [
  { "--top": "292px", "--width": 118, left: "1.5%", animationDelay: "-9s" },
  { "--top": "96px", "--width": 176, right: "3%", animationDelay: "-30s" },
  { "--top": "238px", "--width": 104, right: "13%", animationDelay: "-20s" },
];

/**
 * A village by a lake, with weather, wildlife and a sky for each reading mode. It fills whatever it's in. `column` is
 * how wide the page in front of it is, so that the village can stand to either side.
 */
export default function Lakeside({ column, still }: { column: number; still: boolean }) {
  const mode = useMode();
  const root = useRef<HTMLDivElement>(null);
  const scene = useRef<LakeScene | null>(null);

  // Before it's drawn, so that nothing jumps into place.
  useLayoutEffect(() => {
    const calm = matchMedia("(prefers-reduced-motion: reduce)");
    const start = () => {
      scene.current?.stop();
      // The page already shows the saved mode, which React only learns a moment later.
      const shown = document.documentElement.dataset.mode as Mode;
      // On a phone the page covers nearly all of it, so moving it would only use up the battery.
      const covered = root.current!.clientWidth - column < 120;
      scene.current = startLakeScene(root.current!, shown, still || covered || calm.matches, column);
    };
    start();
    calm.addEventListener("change", start);
    return () => {
      calm.removeEventListener("change", start);
      scene.current?.stop();
      scene.current = null;
    };
  }, [column, still]);

  useEffect(() => {
    scene.current?.go(document.documentElement.dataset.mode as Mode);
  }, [mode]);

  return (
    <div className="lk" data-still={still || undefined}>
      <style dangerouslySetInnerHTML={{ __html: STYLES }} />
      <div ref={root} className="lk-front">
        <div className="lk-stage" data-part="stage">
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
          <Layer art={SMOKE} id="lk-smoke-all" {...live("puff")} />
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
        </div>
      </div>
    </div>
  );
}
