"use client";

import { type ReactNode, useState } from "react";
import type { Guide } from "@/lib/guide";
import { isNamed } from "@/lib/guide";
import {
  type Cast,
  crowdAt,
  deedOf,
  initial,
  lastNamed,
  lastSeen,
  linksOf,
  placesIn,
  roleOf,
  splitName,
  type Told,
} from "@/lib/story";
import type { Place, Subject } from "@/lib/types";
import { Mark, midway, type Pick, Section, Soon } from "./parts";

const FACTS = 5;
const LINKS = 6;

interface Props {
  pick: Pick;
  told: Told;
  guide: Guide;
  chapterLabel: (chapter: number) => string;
  onPick: (pick: Pick) => void;
  /** Lists only the chapters someone is in. */
  onFollow: (name: string) => void;
  onOpenPlace: (place: Place) => void;
  onGoToChapter: (chapter: number) => void;
  onAsk: (question: string) => void;
  notes: (about: Subject, name: string) => ReactNode;
}

/** Everything known about whoever or whatever has been chosen. */
export function StoryDetail(props: Props) {
  const { tab, id } = props.pick;
  if (tab === "story") return <ChapterPage {...props} index={Number(id)} />;
  const entry = (tab === "people" ? props.told.people : props.told.places).find((e) => e.id === id);
  return entry ? <EntryPage {...props} entry={entry} /> : null;
}

function EntryPage({
  entry,
  told,
  guide,
  chapterLabel,
  onPick,
  onFollow,
  onOpenPlace,
  onAsk,
  notes,
}: Props & { entry: Cast }) {
  const person = entry.kind === "character";
  const name = midway(entry.name);
  const [all, setAll] = useState({ facts: false, links: false });
  const seen = told.places.find((p) => p.id === entry.last?.place);
  const here = person ? [] : crowdAt(told, entry.id);
  const links = person ? linksOf(guide, entry.id) : [];
  const facts = [...entry.facts].reverse();
  const shown = all.facts ? facts : facts.slice(0, FACTS);
  const others = [...new Set(entry.alsoKnownAs.map(midway))];

  return (
    <>
      <Heading
        mark={<Mark size="large" letter={initial(entry)} shape={person ? "person" : "place"} state={stateOf(entry)} />}
        name={entry.name}
        about={entry.role ?? (others.length > 0 ? `Also called ${others.join(", ")}` : "")}
        onAsk={() => onAsk(person ? `What do we know about ${name} so far?` : `What has happened at ${name} so far?`)}
      />
      <Stats>
        <Stat label="First came up">{chapterLabel(entry.chapters[0] ?? 0)}</Stat>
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

      {notes({ kind: entry.kind, name: entry.name }, name)}

      {facts.length > 0 && (
        <Section title="What you know" count={facts.length}>
          <ul>
            {shown.map((fact, i) => (
              <li key={`${fact.chapter}:${fact.at}:${fact.text}`}>
                <button
                  title="See where it says this"
                  className="group grid w-full grid-cols-[6rem_minmax(0,1fr)] py-1 text-left"
                  onClick={() => onOpenPlace({ chapter: fact.chapter, offset: Math.max(0, fact.at - 1) })}
                >
                  <span className="truncate pr-2 leading-7 text-muted">
                    {shown[i - 1]?.chapter !== fact.chapter && chapterLabel(fact.chapter)}
                  </span>
                  <span className="font-serif text-lg leading-7 decoration-edge underline-offset-4 group-hover:underline">
                    {fact.text}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {facts.length > shown.length && (
            <button className="btn-text mt-1.5" onClick={() => setAll({ ...all, facts: true })}>
              Show {facts.length - shown.length} earlier
            </button>
          )}
        </Section>
      )}

      {links.length > 0 && (
        <Section title={`Connected to ${name}`} count={links.length} aside={<Soon>See as a web</Soon>}>
          <Faces
            people={[...links].reverse().flatMap(({ id, how, before }) => {
              const other = told.people.find((p) => p.id === id);
              const was = before && `Before: ${before.how}, ${chapterLabel(before.chapter)}`;
              return other ? [{ person: other, how, was }] : [];
            })}
            all={all.links}
            onAll={() => setAll({ ...all, links: true })}
            onPick={onPick}
          />
        </Section>
      )}

      {here.length > 0 && (
        <Section title="Last seen here" count={here.length}>
          <Faces
            people={here.map((person) => ({ person, how: chapterLabel(person.last!.chapter) }))}
            all={all.links}
            onAll={() => setAll({ ...all, links: true })}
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
        mark={<Mark size="large" letter={chapter.number.length <= 6 ? chapter.number : ""} shape="chapter" />}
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

function Heading({ mark, name, about, onAsk }: { mark: ReactNode; name: string; about: string; onAsk: () => void }) {
  return (
    <div className="flex items-center gap-x-4.5 gap-y-3.5 max-md:flex-wrap">
      {mark}
      <div className="min-w-0 flex-1 max-md:basis-[calc(100%-6rem)]">
        <h2 className="font-serif text-[27px] leading-tight font-semibold tracking-tight wrap-break-word">{name}</h2>
        {about && <p className="mt-0.5 text-[17px] text-muted">{about}</p>}
      </div>
      <button className="btn-soft shrink-0" onClick={onAsk}>
        Ask the guide
      </button>
    </div>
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

/** Every chapter of the book as a bar, tall where someone comes up. */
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
            <span key={index} className="h-1 min-w-0 flex-1 rounded-xs bg-line" />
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
              <Mark letter={initial(person)} shape="person" state={stateOf(person)} />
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

const stateOf = (entry: Cast) => (entry.died !== undefined ? "died" : isNamed(entry) ? null : "unknown");
