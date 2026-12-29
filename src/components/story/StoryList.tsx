"use client";

import { Fragment, type ReactNode, useEffect, useRef, useState } from "react";
import {
  arrange,
  type Cast,
  crowdAt,
  deedOf,
  lastSeen,
  linksOf,
  type Order,
  placesIn,
  roleOf,
  sortName,
  type Told,
} from "@/lib/story";
import { SortMenu } from "../SortMenu";
import type { Guide } from "@/lib/guide";
import { Switch } from "../settings/fields";
import { Chevron, midway, type Pick, type StoryTab } from "./parts";

const ORDER_NAMES: Record<Order, string> = {
  az: "A to Z",
  mentioned: "Most mentioned",
  recent: "Last seen",
  met: "Order met",
};

type Only = "all" | "now" | "notes";

interface Row {
  id: string;
  /** What's in the margin: a letter or a chapter's number. */
  margin?: string;
  name: string;
  about: string;
  /** Whether what's said is about its link to whoever is chosen. */
  linked?: boolean;
}

interface Props {
  tab: StoryTab;
  picked: string;
  told: Told;
  guide: Guide;
  /** Whether the reader has written about someone or something. */
  noted: (pick: Pick) => boolean;
  chapterLabel: (chapter: number) => string;
  /** A chapter's number and name. */
  chapterTitle: (chapter: number) => string;
  order: Order;
  onOrder: (order: Order) => void;
  query: string;
  onQuery: (query: string) => void;
  onPick: (pick: Pick) => void;
}

const FIND: Record<StoryTab, string> = {
  people: "Find someone",
  places: "Find a place or person",
  story: "Find a chapter or person",
};
const ALL: Record<StoryTab, string> = { people: "Everyone", places: "Everywhere", story: "All chapters" };

export function StoryList(props: Props) {
  const { tab, picked, told, guide, noted, chapterLabel, chapterTitle, order, onOrder, query, onQuery, onPick } = props;
  const [only, setOnly] = useState<Only>("all");
  const [showing, setShowing] = useState(true);
  /** Groups opened or shut by hand. */
  const [flipped, setFlipped] = useState<Record<string, boolean>>({});
  const list = useRef<HTMLDivElement>(null);
  const q = query.trim().toLowerCase();
  const hit = (text: string) => text.toLowerCase().includes(q);
  const calls = (e: Cast) => [e.name, ...e.alsoKnownAs].some(hit);

  useEffect(() => {
    list.current?.querySelector("[aria-pressed=true]")?.scrollIntoView({ block: "nearest" });
  }, [picked]);

  const items = tab === "people" ? told.people : told.places;
  const allowed = (id: string, now: boolean) => only === "all" || (only === "now" ? now : noted({ tab, id }));
  const crowd = (place: string) => crowdAt(told, place);
  const placed = told.people.some((p) => p.last);
  const links = new Map(tab === "people" ? linksOf(guide, picked).map((l) => [l.id, l.how]) : []);

  const rowOf = (entry: Cast): Row => {
    const { id, name } = entry;
    if (tab === "people" && order === "recent") {
      // Where they were, or failing that what they were doing.
      const chapter = lastSeen(entry);
      const place = entry.last?.chapter === chapter && told.places.find((p) => p.id === entry.last!.place);
      return {
        id,
        name,
        about: place
          ? place.name
          : chapter === null
            ? roleOf(entry)
            : deedOf(entry, chapter).replace(/^./, (c) => c.toUpperCase()),
      };
    }
    if (tab === "people") return { id, name, about: links.get(id) ?? roleOf(entry), linked: links.has(id) };
    const here = showing ? crowd(id) : [];
    if (here.length === 0) return { id, name, about: roleOf(entry) };
    const [one, two] = here;
    const about =
      here.length > 2
        ? `${one!.name} and ${here.length - 1} more`
        : here.length === 2
          ? `${one!.name} and ${two!.name}`
          : one!.name;
    return { id, name, about, linked: true };
  };
  const matches = (e: Cast) => calls(e) || hit(e.role ?? "") || (tab === "places" && crowd(e.id).some(calls));

  /** What's in the margin, where the order needs explaining. Only the first of each has it. */
  const marginOf = (entry: Cast) =>
    order === "az"
      ? sortName(entry.name)[0]!.toUpperCase()
      : order === "met" && entry.chapters.length > 0
        ? (told.chapters.find((c) => c.index === entry.chapters[0])?.number ?? "")
        : "";

  let groups: { name: string; shut?: boolean; rows: Row[] }[];
  if (tab === "story") {
    // Looking for a person follows them through the story.
    const who = q ? told.people.filter(calls) : [];
    const rows = told.chapters.flatMap(({ index, number, name }) => {
      const id = String(index);
      const there = who.filter((p) => p.chapters.includes(index));
      if (!allowed(id, true) || !(hit(name) || there.length > 0)) return [];
      const busy = there.find((p) => deedOf(p, index));
      const alone = who.length === 1;
      const { main } = placesIn(told, index);
      const about = busy
        ? `${alone ? "" : `${busy.name} `}${deedOf(busy, index)}`
        : there.length > 0
          ? "is mentioned"
          : (main?.name ?? "");
      return [{ id, margin: number.length <= 6 ? number : "", name, about, linked: !!busy }];
    });
    groups = rows.length > 0 ? [{ name: "", rows }] : [];
  } else {
    groups = arrange(items, order)
      .map((group) => {
        let before = "";
        const rows = group.items
          .filter((e) => matches(e) && allowed(e.id, e.chapters.includes(told.now)))
          .map((e) => {
            const margin = marginOf(e);
            const row = {
              ...rowOf(e),
              ...((order === "az" || order === "met") && { margin: margin === before ? "" : margin }),
            };
            before = margin;
            return row;
          });
        return { ...group, name: group.chapter === undefined ? group.name : chapterTitle(group.chapter), rows };
      })
      .filter((g) => g.rows.length > 0);
  }

  const counts: [Only, string, number][] =
    tab === "story"
      ? [
          ["all", ALL.story, told.chapters.length],
          ["notes", "With notes", told.chapters.filter((c) => noted({ tab, id: String(c.index) })).length],
        ]
      : [
          ["all", ALL[tab], items.length],
          ["now", "This chapter", items.filter((e) => e.chapters.includes(told.now)).length],
          ["notes", "With notes", items.filter((e) => noted({ tab, id: e.id })).length],
        ];
  const lost =
    tab === "places" && showing && placed && !q && only === "all"
      ? told.people.filter((p) => !p.last && p.died === undefined && p.deeds.size > 0)
      : [];

  return (
    <div className="flex min-h-0 flex-col border-line max-md:h-full md:border-r">
      <div className="shrink-0 border-b border-line px-4 pt-3.5 pb-2.5 max-md:bg-shell/85 md:px-7 md:pt-5 md:pb-3">
        <div className="flex gap-2.5">
          <label className="flex h-11 min-w-0 flex-1 items-center gap-2.5 rounded-[10px] border border-edge bg-panel pr-1.5 pl-3.5 transition-colors focus-within:border-leaf focus-within:ring-1 focus-within:ring-leaf">
            <svg
              width="16"
              height="16"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              className="shrink-0"
              aria-hidden
            >
              <circle cx="7" cy="7" r="5" />
              <path d="M11 11l3.6 3.6" />
            </svg>
            <input
              aria-label={FIND[tab]}
              placeholder={FIND[tab]}
              value={query}
              onChange={(e) => onQuery(e.target.value)}
              className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted placeholder:opacity-100"
            />
            {query && (
              <button className="btn-text mx-0" onClick={() => onQuery("")}>
                Clear
              </button>
            )}
          </label>
          {tab !== "story" && <SortMenu names={ORDER_NAMES} order={order} onChange={onOrder} />}
        </div>
        <div role="group" aria-label="Show" className="-mx-1 mt-3 flex gap-1.5 overflow-x-auto [scrollbar-width:none]">
          {counts.map(([key, label, count]) => (
            <button
              key={key}
              aria-pressed={key === only}
              onClick={() => setOnly(key)}
              className="flex min-h-9 items-center gap-1.5 rounded-full px-3 text-[15px] font-semibold whitespace-nowrap text-muted transition-colors -outline-offset-3 hover:bg-tint hover:text-leaf aria-pressed:bg-tint aria-pressed:text-leaf"
            >
              {label}
              <span className="font-normal">{count}</span>
            </button>
          ))}
        </div>
      </div>

      <div ref={list} className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-5 [scrollbar-width:thin]">
        {tab === "places" && placed && (
          <div className="border-b border-line px-4 md:px-7">
            <Switch label="Show who was last seen there" on={showing} onChange={setShowing} />
          </div>
        )}
        {groups.map((group) => {
          const key = `${tab}:${order}:${group.name}`;
          const open = !group.name || q !== "" || only !== "all" || (flipped[key] ?? !group.shut);
          return (
            <section key={group.name}>
              {group.name && (
                <h3 className="sticky top-0 z-1">
                  <button
                    aria-expanded={open}
                    onClick={() => setFlipped({ ...flipped, [key]: !open })}
                    className="flex h-10.5 w-full items-center gap-2 bg-shell px-4 text-[15px] font-semibold text-muted -outline-offset-3 hover:text-leaf md:bg-panel md:px-7"
                  >
                    <span className="truncate">{group.name}</span>
                    <span className="font-normal">{group.rows.length}</span>
                    <Chevron className={`ml-auto ${open ? "" : "-rotate-90"}`} />
                  </button>
                </h3>
              )}
              {open && (
                <ul>
                  {group.rows.map((row) => (
                    <li key={row.id}>
                      <RowButton
                        row={row}
                        on={row.id === picked}
                        noted={noted({ tab, id: row.id })}
                        onClick={() => onPick({ tab, id: row.id })}
                      />
                    </li>
                  ))}
                </ul>
              )}
            </section>
          );
        })}
        {groups.length === 0 && (
          <Aside>
            {only === "notes" && !q
              ? "You haven’t written any notes here yet."
              : only === "now" && !q
                ? `Nothing so far in ${chapterLabel(told.now)}.`
                : q
                  ? "Nothing found in what you’ve read so far."
                  : "Nothing here yet. This fills in as you read."}
          </Aside>
        )}
        {lost.length > 0 && (
          <Aside>
            Whereabouts unknown:{" "}
            {lost.map((p, i) => (
              <Fragment key={p.id}>
                {i > 0 && ", "}
                <button className="btn-text mx-0 px-0.5" onClick={() => onPick({ tab: "people", id: p.id })}>
                  {midway(p.name)}
                </button>
              </Fragment>
            ))}
          </Aside>
        )}
        {tab === "story" && !q && only === "all" && told.ahead > 0 && (
          <Aside>
            {told.ahead} {told.ahead === 1 ? "chapter" : "chapters"} still to read
          </Aside>
        )}
      </div>
    </div>
  );
}

const Aside = ({ children }: { children: ReactNode }) => (
  <p className="px-4 pt-4.5 text-[15px] text-muted md:px-7">{children}</p>
);

function RowButton({ row, on, noted, onClick }: { row: Row; on: boolean; noted: boolean; onClick: () => void }) {
  return (
    <button
      aria-pressed={on}
      title={row.about}
      onClick={onClick}
      // On a phone there isn't room for both on one line.
      className={`relative flex w-full text-left transition-colors -outline-offset-3 max-md:min-h-14 max-md:items-center max-md:px-4 max-md:py-2 md:h-10.5 md:items-baseline md:px-7 md:pt-1.5 ${
        on
          ? "bg-tint before:absolute before:inset-y-0 before:left-0 before:w-[5px] before:bg-leaf"
          : "hover:bg-shell/60 max-md:hover:bg-panel/60"
      }`}
    >
      {row.margin !== undefined && <span className="w-10 shrink-0 text-muted">{row.margin}</span>}
      <span className="flex min-w-0 flex-1 max-md:flex-col md:items-baseline">
        <span className="flex min-w-0 items-center md:max-w-[72%] md:shrink-0">
          <span className={`truncate font-serif text-[19px] leading-normal ${on ? "font-semibold text-leaf" : ""}`}>
            {row.name}
          </span>
          {noted && (
            <span
              role="img"
              aria-label="You’ve written a note"
              className="ml-2 size-3.5 shrink-0 rounded-[3px_3px_8px_3px] bg-note inset-ring-[1.5px] inset-ring-leaf"
            />
          )}
        </span>
        <span
          aria-hidden
          className={`mx-2.5 min-w-3 flex-1 max-md:hidden ${on || !row.about ? "" : row.linked ? "h-px bg-leaf" : "story-dots opacity-75"}`}
        />
        <span
          className={`min-w-0 truncate text-[15.5px] ${on ? "" : row.linked ? "font-semibold text-leaf" : "text-muted"}`}
        >
          {row.about}
        </span>
      </span>
    </button>
  );
}
