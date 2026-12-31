"use client";

import { useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Guide } from "@/lib/guide";
import { type Cast, linksOf, roleOf, type Told } from "@/lib/story";
import { BOX, layOut, lineAcross, type Point, webOf } from "@/lib/web";
import { Leaf } from "../Leaf";
import { midway, type Pick } from "./parts";

interface Props {
  entry: Cast;
  guide: Guide;
  told: Told;
  chapterLabel: (chapter: number) => string;
  onPick: (pick: Pick) => void;
  /** Shows everyone as a list instead. */
  onList: () => void;
}

/** Someone's connections as a picture. Choosing anyone in it says how they're connected. */
export function Web({ entry, guide, told, chapterLabel, onPick, onList }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [chosen, setChosen] = useState<string | null>(null);
  const { ring, across, more } = useMemo(() => webOf(guide, told, entry.id), [guide, told, entry.id]);
  const layout = useMemo(() => layOut(ring.length, width), [ring.length, width]);

  useLayoutEffect(() => {
    const el = box.current!;
    const measure = () => setWidth(el.clientWidth);
    measure();
    const watcher = new ResizeObserver(measure);
    watcher.observe(el);
    return () => watcher.disconnect();
  }, []);

  // Whoever was chosen can go if the marker moves back.
  const at = ring.findIndex((one) => one.person.id === chosen);
  const near = new Set(at < 0 ? [] : [at, ...across.filter((line) => line.includes(at)).flat()]);
  const name = midway(entry.name);

  return (
    <>
      <div ref={box} className="relative" style={{ height: width ? layout.height : undefined }}>
        {width > 0 && (
          <>
            <svg aria-hidden className="absolute inset-0 size-full fill-none">
              {across.map(([from, to]) => {
                const on = from === at || to === at;
                return (
                  <path
                    key={`${from} ${to}`}
                    d={lineAcross(layout, from, to)}
                    strokeWidth={on ? 2 : 1.25}
                    className={`story-line ${on ? "stroke-leaf" : "stroke-edge"} ${at < 0 || on ? "" : "opacity-25"}`}
                  />
                );
              })}
              {layout.points.map(({ x, y }, i) => (
                <path
                  key={ring[i]!.person.id}
                  d={`M${layout.middle.x} ${layout.middle.y}L${x} ${y}`}
                  strokeWidth={i === at ? 3.5 : 2.25}
                  className={`story-line stroke-leaf ${at < 0 || i === at ? "" : "opacity-25"}`}
                />
              ))}
            </svg>
            <div className="absolute flex flex-col items-center" style={placed(layout.middle, layout.room)}>
              <Face person={entry} />
            </div>
            <ul aria-label={`Connected to ${name}`}>
              {ring.map(({ person }, i) => (
                <li key={person.id} className="absolute" style={placed(layout.points[i]!, layout.room)}>
                  <button
                    aria-pressed={i === at}
                    className="group flex w-full flex-col items-center rounded-[10px]"
                    onClick={() => setChosen(i === at ? null : person.id)}
                  >
                    <Face person={person} on={i === at} faint={at >= 0 && !near.has(i)} />
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
      <div aria-live="polite" className="mt-3 rounded-xl border border-line px-4.5 py-3">
        {at < 0 ? (
          <p className="text-muted">
            Choose someone to see how they’re connected to {name}.
            {across.length > 0 && " Thin lines join people who are connected to each other."}
          </p>
        ) : (
          <Chosen
            key={chosen}
            {...ring[at]!}
            others={linksOf(guide, ring[at]!.person.id).flatMap(({ id, how }) => {
              const other = ring.find((one) => one.person.id === id)?.person;
              return other ? [{ other, how: how || roleOf(other) }] : [];
            })}
            chapterLabel={chapterLabel}
            onPick={onPick}
          />
        )}
      </div>
      {more > 0 && (
        <button className="btn-text mt-1.5" onClick={onList}>
          {more} more in the list
        </button>
      )}
    </>
  );
}

export const placed = ({ x, y }: Point, room: number) => ({ left: x - room / 2, top: y - BOX.above, width: room });

/** A leaf with its name under it. Lines pass behind both, even when they're faint, so that the name can be read. */
export function Face({ person, on, faint }: { person: Cast; on?: boolean; faint?: boolean }) {
  const fade = "transition-opacity motion-reduce:transition-none";
  const shown = faint ? "opacity-50 group-hover:opacity-100 group-focus-visible:opacity-100" : "";
  return (
    <>
      <span className="grid size-13 place-items-center">
        <span className="bg-panel">
          <span className={`block ${fade} ${shown}`}>
            <Leaf entry={person} />
          </span>
        </span>
      </span>
      <span
        title={person.name}
        className="-mt-1.75 line-clamp-3 max-w-full text-center text-[14.5px] leading-[1.2] font-semibold wrap-break-word"
      >
        <span
          className={`rounded-md box-decoration-clone px-1 ${on ? "bg-note text-leaf-strong" : "bg-panel group-hover:bg-tint"}`}
        >
          <span className={`${fade} ${shown}`}>{person.name}</span>
        </span>
      </span>
    </>
  );
}

function Chosen({
  person,
  link: { how, before },
  others,
  chapterLabel,
  onPick,
}: ReturnType<typeof webOf>["ring"][number] & {
  /** Who else in the picture they're connected to. */
  others: { other: Cast; how: string }[];
  chapterLabel: Props["chapterLabel"];
  onPick: Props["onPick"];
}) {
  return (
    <div className="story-page">
      <p className="font-semibold">{person.name}</p>
      <p className="leading-snug">{how || roleOf(person)}</p>
      {before && (
        <p className="mt-0.5 text-[14.5px] leading-snug text-muted">
          Before: {before.how}, {chapterLabel(before.chapter)}
        </p>
      )}
      {others.length > 0 && (
        <>
          <p className="mt-2.5 text-[15px] text-muted">Also connected to</p>
          <ul>
            {others.map(({ other, how }) => (
              <li key={other.id} className="mt-0.5 leading-snug">
                <span className="font-semibold">{other.name}</span>
                {how && `: ${how}`}
              </li>
            ))}
          </ul>
        </>
      )}
      <button className="btn-soft mt-3 max-w-full" onClick={() => onPick({ tab: "people", id: person.id })}>
        <span className="truncate">Go to {midway(person.name)}</span>
      </button>
    </div>
  );
}
