"use client";

import { type ReactNode, useId, useMemo, useRef, useState } from "react";
import type { Guide } from "@/lib/guide";
import { otherNames, savedName } from "@/lib/guide";
import {
  type Cast,
  crowdAt,
  deedOf,
  firstMention,
  lastNamed,
  lastSeen,
  linksOf,
  placesIn,
  roleOf,
  splitName,
  type Told,
} from "@/lib/story";
import { chapterText, sentenceAround } from "@/lib/text";
import type { Chapter, Folder, LeafLook, Place, Subject } from "@/lib/types";
import { type Fact, FactList } from "../FactList";
import { EntryName, Headline } from "../Headline";
import { Leaf } from "../Leaf";
import { LeafEditor } from "./LeafEditor";
import { updateSettings, useSettings } from "@/lib/use-settings";
import { FolderIcon, PlusIcon } from "../icons";
import { NameForm } from "../NameForm";
import { ChapterMark, Chevron, midway, type Pick, Section } from "./parts";
import { Web } from "./Web";

const LINKS = 6;
/** How many connections it takes to make a web. */
const WEB = 2;

interface Props {
  bookId: string;
  pick: Pick;
  told: Told;
  guide: Guide;
  chapters: Chapter[];
  marker: Place;
  folders: Folder[];
  onFile: (entry: Cast, folder: string | null) => void;
  /** Makes a folder with someone in it. */
  onNewFolder: (entry: Cast, name: string) => Promise<void>;
  onHeadline: (entry: Cast, text: string) => void;
  onRename: (entry: Cast, name: string) => void;
  onLeaf: (entry: Cast, look: LeafLook) => void;
  onFirst: (entry: Cast) => void;
  chapterLabel: (chapter: number) => string;
  onPick: (pick: Pick) => void;
  /** Lists only the chapters someone is in. */
  onFollow: (name: string) => void;
  onOpenFact: (fact: Fact) => void;
  onGoToChapter: (chapter: number) => void;
  onAsk: (question: string) => void;
  notes: (about: Subject, name: string) => ReactNode;
}

/** Everything known about whoever or whatever has been chosen. */
export function StoryDetail(props: Props) {
  const { tab, id } = props.pick;
  if (tab === "web") return null;
  if (tab === "story") return <ChapterPage {...props} index={Number(id)} />;
  const entry = (tab === "people" ? props.told.people : props.told.places).find((e) => e.id === id);
  return entry ? <EntryPage {...props} entry={entry} /> : null;
}

function EntryPage({
  bookId,
  entry,
  told,
  guide,
  chapterLabel,
  onPick,
  onFollow,
  onOpenFact,
  onAsk,
  notes,
  chapters,
  marker,
  folders,
  onFile,
  onNewFolder,
  onHeadline,
  onRename,
  onLeaf,
  onFirst,
}: Props & { entry: Cast }) {
  const person = entry.kind === "character";
  const name = midway(entry.name);
  const [allLinks, setAllLinks] = useState(false);
  const seen = told.places.find((p) => p.id === entry.last?.place);
  const here = person ? [] : crowdAt(told, entry.id);
  const links = person ? linksOf(guide, entry.id) : [];
  const { knownOpen, linksAsWeb } = useSettings();
  const asWeb = linksAsWeb && links.length >= WEB;
  const others = [...new Set(otherNames(entry).map(midway))];
  // The book may not use the name that the reader has given them.
  const asked = entry.renamed ? `${name} (“${savedName(entry)}”)` : name;
  const first = useMemo(() => {
    const { chapter, start, end } = firstMention(entry, chapters, marker);
    const text = chapterText(chapters[chapter]!);
    const limit = chapter === marker.chapter ? marker.offset : text.length;
    const span = sentenceAround(text, start, end, limit);
    return { chapter, quote: text.slice(span.start, span.end).replace(/\s+/g, " ").trim() };
  }, [chapters, entry, marker]);

  return (
    <>
      <Heading
        mark={<LeafEditor entry={entry} onChange={(look) => onLeaf(entry, look)} />}
        name={<EntryName bookId={bookId} entry={entry} onSave={(name) => onRename(entry, name)} />}
        about={
          <>
            <Headline bookId={bookId} entry={entry} onSave={(text) => onHeadline(entry, text)} />
            {others.length > 0 && <p className="text-[15px]">Also called {others.join(", ")}</p>}
          </>
        }
        aside={<FolderMenu entry={entry} folders={folders} onFile={onFile} onNew={onNewFolder} />}
        onAsk={() => onAsk(person ? `What do we know about ${asked} so far?` : `What has happened at ${asked} so far?`)}
      />
      <Stats>
        <Stat label="First mentioned">
          <span title={first.quote}>
            <Where onClick={() => onFirst(entry)}>{chapterLabel(first.chapter)}</Where>
          </span>
          <span className="block truncate font-serif text-[15px] font-normal text-muted">{first.quote}</span>
        </Stat>
        {entry.died !== undefined ? (
          <Stat label="Died">
            {seen ? (
              <Where onClick={() => onPick({ tab: "places", id: seen.id })}>
                {seen.name}, {chapterLabel(entry.died)}
              </Where>
            ) : (
              <>Learned in {chapterLabel(entry.died)}</>
            )}
          </Stat>
        ) : seen && entry.last!.chapter === lastSeen(entry) ? (
          <Stat label="Last seen">
            <Where onClick={() => onPick({ tab: "places", id: seen.id })}>
              {seen.name}, {chapterLabel(entry.last!.chapter)}
            </Where>
          </Stat>
        ) : here.length > 0 ? (
          <Stat label="Last seen here">{here.length === 1 ? "1 person" : `${here.length} people`}</Stat>
        ) : (
          <Stat label={person && lastSeen(entry) !== null ? "Last seen" : "Last came up"}>
            {chapterLabel(lastSeen(entry) ?? lastNamed(entry))}
          </Stat>
        )}
        <Life
          chapters={entry.chapters}
          told={told}
          chapterLabel={chapterLabel}
          onPick={onPick}
          onFollow={person ? () => onFollow(entry.name) : undefined}
        />
      </Stats>

      {notes({ kind: entry.kind, name: savedName(entry) }, name)}

      {entry.facts.length > 0 && (
        <section className="mt-7">
          <h3>
            <button
              aria-expanded={knownOpen}
              className="-mx-2 flex min-h-11 w-[calc(100%+1rem)] items-center gap-2 rounded-lg px-2 text-left font-semibold hover:bg-shell"
              onClick={() => updateSettings({ knownOpen: !knownOpen })}
            >
              What you know
              <span className="font-normal text-muted">{entry.facts.length}</span>
              <Chevron className={`ml-auto text-muted ${knownOpen ? "rotate-180" : ""}`} />
            </button>
          </h3>
          {knownOpen && (
            <div className="mt-1">
              <FactList facts={entry.facts} chapterLabel={chapterLabel} onOpen={onOpenFact} />
            </div>
          )}
        </section>
      )}

      {links.length > 0 && (
        <Section
          title={`Connected to ${name}`}
          count={links.length}
          aside={
            links.length >= WEB && (
              <button className="btn-text" onClick={() => updateSettings({ linksAsWeb: !asWeb })}>
                {asWeb ? "See as a list" : "See as a web"}
              </button>
            )
          }
        >
          {asWeb ? (
            <Web
              entry={entry}
              guide={guide}
              told={told}
              chapterLabel={chapterLabel}
              onPick={onPick}
              onList={() => {
                setAllLinks(true);
                updateSettings({ linksAsWeb: false });
              }}
            />
          ) : (
            <Faces
              people={[...links].reverse().flatMap(({ id, how, before }) => {
                const other = told.people.find((p) => p.id === id);
                const was = before && `Before: ${before.how}, ${chapterLabel(before.chapter)}`;
                return other ? [{ person: other, how, was }] : [];
              })}
              all={allLinks}
              onAll={() => setAllLinks(true)}
              onPick={onPick}
            />
          )}
        </Section>
      )}

      {here.length > 0 && (
        <Section title="Last seen here" count={here.length}>
          <Faces
            people={here.map((person) => ({ person, how: chapterLabel(person.last!.chapter) }))}
            all={allLinks}
            onAll={() => setAllLinks(true)}
            onPick={onPick}
          />
        </Section>
      )}
    </>
  );
}

function ChapterPage({ index, told, chapterLabel, onPick, onGoToChapter, onAsk, notes }: Props & { index: number }) {
  const [all, setAll] = useState(false);
  const at = told.chapters.findIndex((c) => c.index === index);
  const chapter = told.chapters[at];
  if (!chapter) return null;
  const step = (by: number) => {
    const to = told.chapters[at + by];
    return { disabled: !to, onClick: () => to && onPick({ tab: "story", id: String(to.index) }) };
  };
  const has = (e: Cast) => e.facts.some((f) => f.chapter === index) || e.deeds.has(index);
  const { places } = placesIn(told, index);
  const people = told.people.filter(has).map((person) => ({ person, how: deedOf(person, index) }));
  const label = chapterLabel(index);

  return (
    <>
      <Heading
        mark={<ChapterMark number={chapter.number.length <= 6 ? chapter.number : ""} />}
        name={chapter.name}
        about={chapter.name === label ? "" : label}
        onAsk={() => onAsk(`What happened in ${label}?`)}
      />
      {chapter.summary && <p className="mt-5 font-serif text-[19px] leading-[1.55]">{chapter.summary}</p>}
      <div className="mt-5 flex gap-2">
        <button className="btn-soft" {...step(-1)}>
          Previous
        </button>
        <button className="btn-soft" {...step(1)}>
          Next
        </button>
      </div>
      <Stats>
        <Stat label="Where">
          {places.length === 0
            ? "Not known yet"
            : places.map((p) => (
                <span key={p.id} className="block">
                  <Where onClick={() => onPick({ tab: "places", id: p.id })}>{p.name}</Where>
                </span>
              ))}
        </Stat>
        <Stat label="In the book">
          <Where onClick={() => onGoToChapter(index)}>Go to this chapter</Where>
        </Stat>
      </Stats>

      {notes({ kind: "chapter", chapter: index }, "this chapter")}

      {people.length > 0 && (
        <Section title="Who’s in it" count={people.length}>
          <Faces people={people} all={all} onAll={() => setAll(true)} onPick={onPick} />
        </Section>
      )}
    </>
  );
}

function Heading({
  mark,
  name,
  about,
  aside,
  onAsk,
}: {
  mark: ReactNode;
  name: ReactNode;
  about: ReactNode;
  aside?: ReactNode;
  onAsk: () => void;
}) {
  return (
    <div className={`flex items-center gap-x-4.5 gap-y-3.5 ${aside ? "flex-wrap" : "max-md:flex-wrap"}`}>
      {mark}
      <div className={`min-w-0 flex-1 max-md:basis-[calc(100%-6rem)] ${aside ? "basis-[calc(100%-6rem)]" : ""}`}>
        <h2 className="font-serif text-[27px] leading-tight font-semibold tracking-tight wrap-break-word">{name}</h2>
        {about && <div className="mt-0.5 text-[17px] text-muted">{about}</div>}
      </div>
      <span className="flex shrink-0 flex-wrap gap-2">
        {aside}
        <button className="btn-soft" onClick={onAsk}>
          Ask the guide
        </button>
      </span>
    </div>
  );
}

/** Which folder someone or somewhere is in, and a way to change it without dragging. */
function FolderMenu({
  entry,
  folders,
  onFile,
  onNew,
}: {
  entry: Cast;
  folders: Folder[];
  onFile: Props["onFile"];
  onNew: Props["onNewFolder"];
}) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [naming, setNaming] = useState(false);
  const mine = folders.find((f) => entry.names.some((n) => f.items.includes(n.text)));
  const choose = (folder: string | null) => {
    onFile(entry, folder);
    menu.current?.hidePopover();
  };
  return (
    <>
      <button
        ref={button}
        type="button"
        popoverTarget={id}
        aria-label={mine ? `In the folder ${mine.name}` : "Put in a folder"}
        className="btn-soft max-w-44 px-3"
      >
        <FolderIcon />
        <span className="truncate">{mine?.name ?? "Folder"}</span>
        <Chevron />
      </button>
      <div
        ref={menu}
        id={id}
        popover="auto"
        onBeforeToggle={() => {
          const { bottom, left } = button.current!.getBoundingClientRect();
          menu.current!.style.top = `${bottom + 8}px`;
          menu.current!.style.left = `${Math.min(left, window.innerWidth - 256)}px`;
        }}
        onToggle={(e) => {
          if (e.newState === "closed") setNaming(false);
        }}
        className="story-menu fixed inset-auto m-0 w-60 rounded-xl border border-line bg-panel p-1.5 text-ink shadow-xl"
      >
        {[...folders, null].map((folder) => (
          <button
            key={folder?.id ?? "none"}
            type="button"
            aria-pressed={folder?.id === mine?.id}
            className="grid w-full grid-cols-[1.4rem_1fr] rounded-lg px-3 py-2 text-left font-semibold hover:bg-tint"
            onClick={() => choose(folder?.id ?? null)}
          >
            <span aria-hidden className="text-leaf">
              {folder?.id === mine?.id && "✓"}
            </span>
            <span className="truncate">{folder?.name ?? "No folder"}</span>
          </button>
        ))}
        <div className="mt-1 border-t border-line pt-1">
          {naming ? (
            <NameForm
              name="New folder"
              onSave={(name) => {
                void onNew(entry, name);
                menu.current?.hidePopover();
              }}
              onCancel={() => setNaming(false)}
            />
          ) : (
            <button
              type="button"
              className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left font-semibold text-leaf hover:bg-tint"
              onClick={() => setNaming(true)}
            >
              <PlusIcon />
              New folder
            </button>
          )}
        </div>
      </div>
    </>
  );
}

const Stats = ({ children }: { children: ReactNode }) => (
  <dl className="mt-5.5 grid grid-cols-2 rounded-xl border border-line *:px-4.5 *:py-3 [&>:nth-child(2)]:border-l [&>:nth-child(2)]:border-line">
    {children}
  </dl>
);

const Stat = ({ label, children }: { label: string; children: ReactNode }) => (
  <div>
    <dt className="text-[15px] text-muted">{label}</dt>
    <dd className="font-semibold">{children}</dd>
  </div>
);

const Where = ({ onClick, children }: { onClick: () => void; children: ReactNode }) => (
  <button
    onClick={onClick}
    className="rounded-sm text-left font-semibold text-leaf transition-colors hover:bg-tint hover:ring-4 hover:ring-tint"
  >
    {children}
  </button>
);

/** Every chapter of the story as a bar. Those read so far stand up, and are coloured in where someone comes up. */
function Life({
  chapters,
  told,
  chapterLabel,
  onPick,
  onFollow,
}: {
  told: Told;
  chapterLabel: Props["chapterLabel"];
  onPick: Props["onPick"];
  chapters: number[];
  onFollow?: () => void;
}) {
  const [over, setOver] = useState<number | null>(null);
  const inStory = chapters.filter((c) => told.chapters.some((t) => t.index === c));
  const title = over === null ? null : told.chapters.find((c) => c.index === over);
  return (
    <div className="col-span-2 border-t border-line">
      <dt className="flex flex-wrap justify-between gap-x-3 text-[15px] text-muted">
        {title && splitName(title.name).number === "" ? (
          <span className="truncate">
            {chapterLabel(title.index)}
            {title.name !== chapterLabel(title.index) && `: ${title.name}`}
          </span>
        ) : title ? (
          chapterLabel(title.index)
        ) : (
          `In ${inStory.length} of ${told.chapters.length} ${told.chapters.length === 1 ? "chapter" : "chapters"} so far`
        )}
        {onFollow && <Where onClick={onFollow}>Follow through the story</Where>}
      </dt>
      <dd
        className={`mt-2 flex h-6.5 items-end ${told.chapters.length + told.ahead > 30 ? "gap-0.5" : "gap-[3px]"}`}
        onPointerLeave={() => setOver(null)}
      >
        {told.chapters.map(({ index }) =>
          inStory.includes(index) ? (
            <button
              key={index}
              aria-label={chapterLabel(index)}
              className="group flex h-full min-w-0 flex-1 items-end"
              onPointerEnter={(e) => e.pointerType === "mouse" && setOver(index)}
              onFocus={() => setOver(index)}
              onBlur={() => setOver(null)}
              onClick={() => onPick({ tab: "story", id: String(index) })}
            >
              <span className="h-5 w-full rounded-xs bg-leaf transition-[height] group-hover:h-6.5 motion-reduce:transition-none" />
            </button>
          ) : (
            <span
              key={index}
              className="flex h-full min-w-0 flex-1 items-end"
              onPointerEnter={(e) => e.pointerType === "mouse" && setOver(index)}
            >
              <span className="h-5 w-full rounded-xs bg-line" />
            </span>
          ),
        )}
        {Array.from({ length: told.ahead }, (_, i) => (
          <span key={i} className="h-1 min-w-0 flex-1 rounded-xs inset-ring inset-ring-line" />
        ))}
      </dd>
    </div>
  );
}

/** People, each with a few words on why they're listed. */
function Faces({
  people,
  all,
  onAll,
  onPick,
}: {
  people: { person: Cast; how: string; was?: string | null }[];
  all: boolean;
  onAll: () => void;
  onPick: (pick: Pick) => void;
}) {
  const shown = all ? people : people.slice(0, LINKS);
  return (
    <>
      <ul className="-mx-2.5 grid gap-x-3 gap-y-1 md:grid-cols-2">
        {shown.map(({ person, how, was }) => (
          <li key={person.id}>
            <button
              className="flex w-full items-start gap-3 rounded-[10px] px-2.5 py-2 text-left transition-colors hover:bg-tint"
              onClick={() => onPick({ tab: "people", id: person.id })}
            >
              <Leaf entry={person} />
              <span className="min-w-0">
                <span className="block font-semibold">{person.name}</span>
                <span className="block leading-snug">{how || roleOf(person)}</span>
                {was && <span className="mt-0.5 block text-[14.5px] leading-snug text-muted">{was}</span>}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {people.length > shown.length && (
        <button className="btn-text mt-1.5" onClick={onAll}>
          Show {people.length - shown.length} more
        </button>
      )}
    </>
  );
}
