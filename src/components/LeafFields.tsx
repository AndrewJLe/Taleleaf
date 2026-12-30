"use client";

import { useState } from "react";
import type { GuideEntry } from "@/lib/guide";
import { firstLetters, LETTERS } from "@/lib/headlines";
import { LEAF_COLORS, LEAF_NAMES } from "@/lib/leaves";
import { css } from "@/lib/shade";
import { initial } from "@/lib/story";
import { type LeafLook, LEAVES, type Shade } from "@/lib/types";
import { ColorWheel } from "./ColorWheel";
import { Leaf } from "./Leaf";

/** What the wheel starts from: the green that leaves usually have. */
const USUAL: Shade = [150, 42, 82];

/** Choosing the shape, colour and letters of someone's leaf. */
export function LeafFields({
  entry,
  look,
  onChange,
}: {
  entry: GuideEntry;
  look: LeafLook;
  onChange: (look: LeafLook) => void;
}) {
  const [wheel, setWheel] = useState(false);
  const shape = look.shape ?? (entry.kind === "character" ? "leaf" : "pin");
  const set = (changes: LeafLook) => onChange({ ...look, ...changes });
  const isPreset = LEAF_COLORS.some(([, shade]) => shade.join() === look.color?.join());
  return (
    <div>
      <div role="group" aria-label="Shape" className="grid grid-cols-8 gap-1 max-sm:grid-cols-4">
        {LEAVES.map((s) => (
          <button
            key={s}
            type="button"
            title={LEAF_NAMES[s]}
            aria-label={LEAF_NAMES[s]}
            aria-pressed={s === shape}
            className="grid h-12 place-items-center rounded-lg hover:bg-shell aria-pressed:bg-tint aria-pressed:inset-ring-2 aria-pressed:inset-ring-leaf"
            onClick={() => set({ shape: s })}
          >
            <Leaf entry={{ ...entry, leaf: { ...look, shape: s } }} />
          </button>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2.5">
        <span role="group" aria-label="Color" className="flex flex-wrap items-center gap-2">
          {LEAF_COLORS.map(([name, shade]) => (
            <button
              key={name}
              type="button"
              title={name}
              aria-label={name}
              aria-pressed={look.color?.join() === shade.join()}
              className="size-6.5 rounded-full outline-offset-2 aria-pressed:outline-2 aria-pressed:outline-leaf"
              style={{ background: css(shade) }}
              onClick={() => set({ color: shade })}
            />
          ))}
          <button
            type="button"
            title="Any color"
            aria-label="Any color"
            aria-expanded={wheel}
            className={`color-wheel size-6.5 rounded-full outline-offset-2 ${look.color && !isPreset ? "outline-2 outline-leaf" : ""}`}
            onClick={() => setWheel(!wheel)}
          />
        </span>
        <label className="ml-auto flex items-center gap-2 text-[15px]">
          Letters
          <input
            value={look.letters ?? ""}
            placeholder={initial({ ...entry, leaf: undefined })}
            title={`Up to ${LETTERS}`}
            autoComplete="off"
            // Some letters take several keys to write, so it's cut to length afterwards.
            maxLength={16}
            onChange={(e) => set({ letters: firstLetters(e.target.value) })}
            className="min-h-10 w-14 rounded-lg border border-edge bg-page px-2 text-center font-serif text-lg placeholder:text-muted placeholder:opacity-100"
          />
        </label>
      </div>
      {wheel && (
        <div className="mx-auto mt-3 w-48">
          <ColorWheel shade={look.color ?? USUAL} onPick={(color) => set({ color })} />
        </div>
      )}
    </div>
  );
}
