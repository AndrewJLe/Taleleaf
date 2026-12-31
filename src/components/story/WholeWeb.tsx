"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Guide } from "@/lib/guide";
import { type Cast, linksOf, roleOf, type Told } from "@/lib/story";
import { arrangeWeb, columnsIn, drawWeb, FIRST, wholeWeb } from "@/lib/whole-web";
import { Leaf } from "../Leaf";
import { EVERYONE, midway, type Pick } from "./parts";
import { Face, placed } from "./Web";

interface Props {
  guide: Guide;
  told: Told;
  /** Whoever's connections are picked out, or EVERYONE. */
  chosen: string;
  onChoose: (id: string) => void;
  /** Whether to show everyone, even if there are a great many. */
  all: boolean;
  onAll: (all: boolean) => void;
  chapterLabel: (chapter: number) => string;
  onPick: (pick: Pick) => void;
}

/** Everyone in the story so far and how they're connected, as one picture. Choosing anyone picks out their part of it. */
export function WholeWeb({ guide, told, chosen, onChoose, all, onAll, chapterLabel, onPick }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = box.current!;
    const measure = () => setWidth(el.clientWidth);
    measure();
    const watcher = new ResizeObserver(measure);
    watcher.observe(el);
    return () => watcher.disconnect();
  }, []);

  const columns = columnsIn(width);
  const most = columns > 4 ? FIRST.wide : FIRST.narrow;
  const first = useMemo(() => wholeWeb(guide, told, most), [guide, told, most]);
  // Someone who was left out can still be chosen, from the list of who somebody else is connected to.
  const missing = chosen !== EVERYONE && ![...first.people, ...first.alone].some((p) => p.id === chosen);
  const full = all || missing;
  const web = useMemo(() => (full ? wholeWeb(guide, told) : first), [full, guide, told, first]);
  const { people, lines, alone, more } = web;
  // Until it's been measured there's no telling how many fit side by side.
  const measured = width > 0;
  const spots = useMemo(
    () => (measured ? arrangeWeb(people.length, lines, columns) : null),
    [people.length, lines, columns, measured],
  );
  const { room, height, points, paths } = useMemo(
    () => (spots ? drawWeb(spots, lines, width) : drawWeb([], [], 0)),
    [spots, lines, width],
  );

  const person = told.people.find((p) => p.id === chosen);
  const at = people.findIndex((p) => p.id === chosen);
  const near = new Set([at, ...lines.filter((line) => line.includes(at)).flat()]);
  const choose = (id: string) => onChoose(id === chosen ? EVERYONE : id);

  // On a phone, what's said about them takes some of the picture's room.
  useEffect(() => {
    scroller.current?.querySelector("[aria-pressed=true]")?.scrollIntoView({ block: "nearest" });
  }, [chosen, spots]);

  return (
    <div className="flex h-full min-h-0 flex-col bg-panel md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,20.5rem)]">
      <div
        ref={scroller}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pt-5 pb-6 [scrollbar-width:thin] md:px-6 md:pt-7"
      >
        <div ref={box} className="relative" style={{ height }}>
          {points.length > 0 && (
            <>
              <svg aria-hidden className="absolute inset-0 size-full fill-none">
                {lines.map((line, i) => {
                  const on = line.includes(at);
                  return (
                    <path
                      key={line.join()}
                      d={paths[i]}
                      strokeWidth={on ? 3 : 1.5}
                      className={`story-line ${on ? "stroke-leaf" : "stroke-edge"} ${at < 0 || on ? "" : "opacity-25"}`}
                    />
                  );
                })}
              </svg>
              <ul aria-label="Everyone who’s connected">
                {people.map((one, i) => (
                  <li key={one.id} className="absolute scroll-my-4" style={placed(points[i]!, room)}>
                    <button
                      aria-pressed={i === at}
                      className="group flex w-full scroll-my-4 flex-col items-center rounded-[10px]"
                      onClick={() => choose(one.id)}
                    >
                      <Face person={one} on={i === at} faint={person !== undefined && !near.has(i)} />
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
        {(more > 0 || (all && first.more > 0)) && (
          <div className="mt-1 text-center">
            <button className="btn-soft" onClick={() => onAll(!all)}>
              {more > 0 ? `Show ${more} more` : "Show fewer"}
            </button>
          </div>
        )}
        {alone.length > 0 && (
          <section className={`px-2 md:px-0 ${people.length > 0 ? "mt-6 border-t border-line pt-4" : ""}`}>
            <h3 className="text-[15px] font-semibold text-muted">
              Not connected to anyone yet <span className="font-normal">{alone.length}</span>
            </h3>
            <ul className="mt-2 flex flex-wrap gap-x-2 gap-y-1">
              {alone.map((one) => (
                <li key={one.id} className="max-w-full">
                  <button
                    aria-pressed={one.id === chosen}
                    className="flex min-h-12 max-w-full items-center gap-2.5 rounded-[10px] py-1 pr-3 pl-1.5 text-left leading-tight font-semibold transition-colors hover:bg-tint aria-pressed:bg-note aria-pressed:text-leaf-strong"
                    onClick={() => choose(one.id)}
                  >
                    <Leaf entry={one} />
                    <span className="min-w-0 wrap-break-word">{one.name}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
        {told.people.length === 0 && (
          <p className="px-2 text-muted">Nobody here yet. This fills in as you read.</p>
        )}
      </div>
      {told.people.length > 0 && (
        <aside
          aria-label="How they’re connected"
          aria-live="polite"
          className="max-h-[46%] shrink-0 overflow-y-auto overscroll-contain border-line px-4.5 py-3 [scrollbar-width:thin] max-md:border-t md:max-h-none md:border-l md:px-6 md:py-7"
        >
          {person ? (
            <About
              key={person.id}
              person={person}
              guide={guide}
              told={told}
              chapterLabel={chapterLabel}
              onChoose={onChoose}
              onPick={onPick}
            />
          ) : (
            <>
              <h3 className="font-serif text-[21px] leading-tight font-semibold max-md:hidden">Everyone so far</h3>
              <p className="text-muted md:mt-2">
                {lines.length > 0
                  ? "A line joins two people who are connected. Choose someone to see how."
                  : "Nobody you’ve met is connected yet. Lines appear here as you read."}
              </p>
            </>
          )}
        </aside>
      )}
    </div>
  );
}

function About({
  person,
  guide,
  told,
  chapterLabel,
  onChoose,
  onPick,
}: { person: Cast } & Omit<Props, "chosen" | "all" | "onAll">) {
  // The latest found out comes first, as in the list on their own page.
  const links = linksOf(guide, person.id)
    .reverse()
    .flatMap((link) => {
      const other = told.people.find((p) => p.id === link.id);
      return other && other !== person ? [{ ...link, other }] : [];
    });
  const role = roleOf(person);
  return (
    <div className="story-page">
      <div className="flex items-start justify-between gap-3">
        <h3 className="min-w-0 font-serif text-[21px] leading-tight font-semibold wrap-break-word">{person.name}</h3>
        <button className="btn-text -my-1 min-h-9 shrink-0" onClick={() => onChoose(EVERYONE)}>
          Clear
        </button>
      </div>
      {role && <p className="mt-0.5 leading-snug text-muted">{role}</p>}
      <button className="btn-soft mt-3 max-w-full" onClick={() => onPick({ tab: "people", id: person.id })}>
        <span className="truncate">Go to {midway(person.name)}</span>
      </button>
      {links.length > 0 ? (
        <>
          <p className="mt-4 text-[15px] text-muted">Connected to</p>
          <ul className="-mx-2.5 mt-0.5">
            {links.map(({ other, how, before }) => (
              <li key={other.id}>
                <button
                  className="w-full rounded-[10px] px-2.5 py-1.5 text-left leading-snug transition-colors hover:bg-tint"
                  onClick={() => onChoose(other.id)}
                >
                  <span className="block font-semibold">{other.name}</span>
                  <span className="block">{how || roleOf(other)}</span>
                  {before && (
                    <span className="mt-0.5 block text-[14.5px] text-muted">
                      Before: {before.how}, {chapterLabel(before.chapter)}
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="mt-3 leading-snug text-muted">Nothing you’ve read connects them to anyone yet.</p>
      )}
    </div>
  );
}
