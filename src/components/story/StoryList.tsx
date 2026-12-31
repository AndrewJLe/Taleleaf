"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";
import { arrange, type Cast, deedOf, type Order, placesIn, roleOf, sortName, type Told } from "@/lib/story";
import { orderFolders, mayRemoveFolder, removeFolder, renameFolder } from "@/lib/folders";
import { inFolders } from "@/lib/story";
import type { Folder } from "@/lib/types";
import { useCarry } from "@/lib/use-carry";
import { useReorder } from "@/lib/use-reorder";
import { Listener } from "../Listener";
import type { SpringMood } from "@/spring/moods";
import { CrossIcon, FolderIcon, GripIcon, PencilIcon, PlusIcon } from "../icons";
import { CarriedName } from "../CarriedName";
import { NameForm } from "../NameForm";
import { SortMenu } from "../SortMenu";
import { Chevron, type Pick, type StoryTab } from "./parts";

const ORDER_NAMES: Record<Order, string> = {
  az: "A to Z",
  mentioned: "Most mentioned",
  recent: "Last seen",
  met: "Order met",
  mine: "Custom",
};

type Only = "all" | "now" | "notes";

interface Row {
  id: string;
  /** What's in the margin: a letter or a chapter's number. */
  margin?: string;
  name: string;
  about: string;
  /** Whether what's said is about whoever is being looked for. */
  linked?: boolean;
}

interface Props {
  /** The reader's folders for this tab. */
  folders: Folder[];
  onNewFolder: () => Promise<Folder>;
  onFile: (entry: Cast, folder: string | null, before: Cast | null) => void;
  tab: StoryTab;
  picked: string;
  told: Told;
  /** Whether the reader has written about someone or something. */
  noted: (pick: Pick) => boolean;
  chapterLabel: (chapter: number) => string;
  /** A chapter's number and name. */
  chapterTitle: (chapter: number) => string;
  order: Order;
  onOrder: (order: Order) => void;
  query: string;
  /** Whether the guide is still catching up. */
  updating: boolean;
  onQuery: (query: string) => void;
  onPick: (pick: Pick) => void;
}

const FIND: Record<StoryTab, string> = {
  people: "Find someone",
  places: "Find a place or person",
  story: "Find a chapter or person",
};
const MISSING: Record<StoryTab, string> = {
  people: "Nobody you’ve met is called that",
  places: "Nowhere you’ve been is called that",
  story: "That hasn’t come up in what you’ve read",
};
const ALL: Record<StoryTab, string> = { people: "Everyone", places: "Everywhere", story: "All chapters" };

export function StoryList(props: Props) {
  const { tab, picked, told, noted, chapterLabel, chapterTitle, order, onOrder, query, onQuery, onPick } = props;
  const { folders, onNewFolder, onFile, updating } = props;
  /** A folder that's being named. */
  const [naming, setNaming] = useState<string | null>(null);
  const custom = order === "mine" && tab !== "story";
  const [only, setOnly] = useState<Only>("all");
  /** Groups opened or shut by hand. */
  const [flipped, setFlipped] = useState<Record<string, boolean>>({});
  const list = useRef<HTMLDivElement>(null);
  const q = query.trim().toLowerCase();
  const hit = (text: string) => text.toLowerCase().includes(q);
  const calls = (e: Cast) => [e.name, ...e.names.map((n) => n.text)].some(hit);

  useEffect(() => {
    list.current?.querySelector("[aria-pressed=true]")?.scrollIntoView({ block: "nearest" });
  }, [picked]);

  const items = tab === "people" ? told.people : told.places;
  const allowed = (id: string, now: boolean) => only === "all" || (only === "now" ? now : noted({ tab, id }));

  const rowOf = (entry: Cast): Row => ({ id: entry.id, name: entry.name, about: roleOf(entry) });
  const matches = (e: Cast) => calls(e) || hit(roleOf(e));

  /** What's in the margin, where the order needs explaining. Only the first of each has it. */
  const marginOf = (entry: Cast) =>
    order === "az"
      ? sortName(entry.name)[0]!.toUpperCase()
      : order === "met" && entry.chapters.length > 0
        ? (told.chapters.find((c) => c.index === entry.chapters[0])?.number ?? "")
        : "";

  const entryOf = (id: string | null) => items.find((e) => e.id === id);
  const { carried, hold } = useCarry((id, spot) => {
    const entry = entryOf(id);
    if (entry) onFile(entry, spot.zone === LOOSE ? null : spot.zone, entryOf(spot.before) ?? null);
  });
  const sorted = useReorder(
    folders.map((f) => f.id),
    (ids) => void orderFolders(ids),
  );

  let groups: { name: string; folder?: Folder; shut?: boolean; rows: Row[] }[];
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
  } else if (custom) {
    const rowsOf = (entries: Cast[]) =>
      entries.filter((e) => matches(e) && allowed(e.id, e.chapters.includes(told.now))).map(rowOf);
    const { filed, loose } = inFolders(items, folders);
    groups = [
      ...sorted.shown.flatMap((id) => {
        const folder = folders.find((f) => f.id === id);
        return folder ? [{ name: folder.name, folder, rows: rowsOf(filed.get(id) ?? []) }] : [];
      }),
      {
        name: folders.length === 0 ? "" : tab === "people" ? "Everyone else" : "Everywhere else",
        rows: rowsOf(arrange(loose, "az")[0]?.items ?? []),
      },
    ];
    // While looking for something, folders without it only get in the way.
    if (q || only !== "all") groups = groups.filter((g) => g.rows.length > 0);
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

  const { mood, says } = ((): { mood: SpringMood; says: string } => {
    if (updating) return { mood: "writing", says: "Updating your guide…" };
    if (q) return groups.length === 0 ? { mood: "sorry", says: MISSING[tab] } : { mood: "found", says: "Here you go" };
    if (tab === "story") return { mood: "reading", says: "Here’s what’s happened so far" };
    return { mood: "idle", says: tab === "people" ? "Here’s everyone you’ve met" : "Here’s everywhere you’ve been" };
  })();

  return (
    <div data-spring-box className="flex min-h-0 flex-col border-line max-md:h-full md:border-r">
      <div className="shrink-0 border-b border-line px-4 pt-3.5 pb-2.5 max-md:bg-shell/85 md:px-7 md:pt-5 md:pb-3">
        <div className="flex items-end gap-2.5">
          <div className="min-w-0 flex-1">
            <Listener roomy mood={mood} says={says} beat={query.length}>
              <label className="flex h-11 items-center gap-2.5 pr-1.5 pl-3.5">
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
            </Listener>
          </div>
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
        {custom && !q && only === "all" && (
          <button
            className="btn-text mt-1 -mb-1.5 inline-flex min-h-10 items-center gap-2 max-md:mx-1"
            onClick={async () => {
              const { id } = await onNewFolder();
              list.current?.scrollTo({ top: 0 });
              setNaming(id);
            }}
          >
            <PlusIcon />
            New folder
          </button>
        )}
      </div>

      <div ref={list} className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-5 [scrollbar-width:thin]">
        {custom && (
          <ul ref={sorted.list} className="relative">
            {groups.map((group) => {
              const { folder, rows } = group;
              const zone = folder?.id ?? LOOSE;
              const open = q !== "" || only !== "all" || !flipped[zone];
              const over = carried?.spot?.zone === zone;
              const dragging = sorted.lifted === zone;
              return (
                <li
                  key={zone}
                  data-item={folder && zone}
                  data-zone={zone}
                  className={`relative rounded-lg ${over ? "bg-tint inset-ring-2 inset-ring-leaf" : ""} ${dragging ? "z-2 bg-panel shadow-[0_16px_34px_rgb(20_25_20/0.24)] outline-1 outline-leaf" : ""}`}
                >
                  {folder && naming === folder.id ? (
                    <NameForm
                      name={folder.name}
                      onSave={(name) => {
                        void renameFolder(folder.id, name);
                        setNaming(null);
                      }}
                      onCancel={() => setNaming(null)}
                    />
                  ) : (
                    group.name && (
                      <h3 className="reveal flex h-11 items-center gap-0.5 pr-2.5 pl-1 md:pr-5 md:pl-2.5">
                        {folder ? (
                          <button
                            {...sorted.grip(folder.id)}
                            aria-label={`Move ${folder.name}. Use the up and down arrow keys.`}
                            title="Drag to move this folder"
                            className="on-hover grid h-11 w-6 shrink-0 cursor-grab touch-none place-items-center text-muted hover:text-ink"
                          >
                            <GripIcon />
                          </button>
                        ) : (
                          <span className="w-6 shrink-0" />
                        )}
                        <button
                          aria-expanded={open}
                          onClick={() => setFlipped({ ...flipped, [zone]: open })}
                          className="flex h-11 min-w-0 flex-1 items-center gap-2.5 text-left font-semibold hover:text-leaf"
                        >
                          <Chevron className={`text-muted ${open ? "" : "-rotate-90"}`} />
                          {folder && <FolderIcon />}
                          <span className="truncate">{group.name}</span>
                          <span className="font-normal text-muted">{rows.length}</span>
                        </button>
                        {folder && (
                          <>
                            <button
                              aria-label={`Rename ${folder.name}`}
                              title="Rename"
                              className="btn-icon on-hover"
                              onClick={() => setNaming(folder.id)}
                            >
                              <PencilIcon />
                            </button>
                            <button
                              aria-label={`Remove the folder ${folder.name}`}
                              title="Remove this folder. Everyone in it stays in the list"
                              className="btn-icon on-hover"
                              onClick={async () => {
                                if (await mayRemoveFolder(folder, tab === "places" ? "place" : "character"))
                                  void removeFolder(folder.id);
                              }}
                            >
                              <CrossIcon />
                            </button>
                          </>
                        )}
                      </h3>
                    )
                  )}
                  {open && (
                    <ul>
                      {rows.map((row) => (
                        <li
                          key={row.id}
                          data-place={row.id}
                          {...hold(row.id)}
                          className={`relative select-none ${carried?.id === row.id ? "opacity-40" : ""} ${
                            over && folder && carried?.spot?.before === row.id
                              ? "before:absolute before:inset-x-6 before:top-0 before:z-1 before:h-0.5 before:bg-leaf"
                              : ""
                          }`}
                        >
                          <RowButton
                            row={row}
                            on={row.id === picked}
                            noted={noted({ tab, id: row.id })}
                            onClick={() => onPick({ tab, id: row.id })}
                          />
                        </li>
                      ))}
                      {folder && rows.length === 0 && (
                        <li className="px-4 pb-3 text-[15px] text-muted md:pl-15">
                          Drag a name here, or use the Folder button on its page.
                        </li>
                      )}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {carried && <CarriedName carried={carried} name={entryOf(carried.id)?.name ?? ""} />}
        {(custom ? [] : groups).map((group) => {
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
        {groups.every((g) => g.rows.length === 0) && !(custom && !q && only === "all" && items.length > 0) && (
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
        {tab === "story" && !q && only === "all" && told.ahead > 0 && (
          <Aside>
            {told.ahead} {told.ahead === 1 ? "chapter" : "chapters"} still to read
          </Aside>
        )}
      </div>
    </div>
  );
}

/** The zone for whatever isn't in a folder. */
const LOOSE = "loose";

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
