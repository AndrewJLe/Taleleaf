"use client";

import { type KeyboardEvent, type PointerEvent, useEffect, useState } from "react";
import { css } from "@/lib/shade";
import type { Shade } from "@/lib/types";

/** The strongest a colour gets, at the edge of the wheel. */
const STRONGEST = 95;
const DARKEST = 12;

const within = (n: number, least: number, most: number) => Math.min(most, Math.max(least, n));

interface Props {
  shade: Shade;
  /** Told while a colour is being tried out, for showing it. */
  onTry?: (shade: Shade) => void;
  /** Told once it's been chosen. */
  onPick: (shade: Shade) => void;
}

/** Any colour: which one goes round the wheel, how strong goes out from its middle, and the bar makes it darker. */
export function ColorWheel({ shade: saved, onTry, onPick }: Props) {
  const [trying, setTrying] = useState<Shade | null>(null);
  const key = saved.join();
  useEffect(() => setTrying(null), [key]);
  const shade = trying ?? saved;
  const [hue, strength, light] = shade;

  const attempt = (next: Shade) => {
    setTrying(next);
    onTry?.(next);
    return next;
  };
  /** Strengthening white or black would show nothing, so it gives a little way first. */
  const lit = (l: number) => within(l, 14, 92);

  function at(e: PointerEvent<HTMLElement>): Shade {
    const { left, top, width } = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - left) / width - 0.5;
    const y = (e.clientY - top) / width - 0.5;
    const turn = (Math.atan2(y, x) * 180) / Math.PI;
    return [Math.round(turn + 360) % 360, Math.round(Math.min(1, Math.hypot(x, y) * 2) * STRONGEST), lit(light)];
  }

  function onKey(e: KeyboardEvent) {
    const [turn, more] = { ArrowLeft: [-6, 0], ArrowRight: [6, 0], ArrowUp: [0, 6], ArrowDown: [0, -6] }[e.key] ?? [];
    if (turn === undefined || more === undefined) return;
    e.preventDefault();
    onPick(attempt([(hue + turn + 360) % 360, within(strength + more, 0, STRONGEST), lit(light)]));
  }

  const angle = (hue * Math.PI) / 180;
  const out = (strength / STRONGEST) * 50;
  const dark = 100 - light;
  return (
    <div>
      <div
        role="slider"
        tabIndex={0}
        aria-label="Color. Left and right change it, up and down change how strong it is"
        aria-valuemin={0}
        aria-valuemax={360}
        aria-valuenow={hue}
        aria-valuetext={`Hue ${hue}, strength ${strength}`}
        className="color-wheel relative mx-auto size-48 cursor-crosshair touch-none rounded-full ring-1 ring-edge"
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          attempt(at(e));
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) attempt(at(e));
        }}
        onPointerUp={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) onPick(attempt(at(e)));
        }}
        onPointerCancel={() => setTrying(null)}
        onKeyDown={onKey}
      >
        <span
          className="pointer-events-none absolute -m-3.25 size-6.5 rounded-full border-3 border-white shadow-[0_0_0_1.5px_#17231e,0_2px_6px_rgb(0_0_0/0.35)]"
          style={{
            left: `${50 + Math.cos(angle) * out}%`,
            top: `${50 + Math.sin(angle) * out}%`,
            background: css(shade),
          }}
        />
      </div>
      <label className="mt-3 block font-semibold">
        Light to dark
        <input
          type="range"
          min={0}
          max={100 - DARKEST}
          value={dark}
          className="slider block w-full"
          style={{ "--filled": `${(dark / (100 - DARKEST)) * 100}%` } as React.CSSProperties}
          onChange={(e) => attempt([hue, strength, 100 - Number(e.target.value)])}
          onPointerUp={() => trying && onPick(trying)}
          onKeyUp={() => trying && onPick(trying)}
          onBlur={() => trying && onPick(trying)}
        />
      </label>
    </div>
  );
}
