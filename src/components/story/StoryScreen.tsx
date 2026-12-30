"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { mentions } from "@/lib/guide";
import { arrange, shortName, tell } from "@/lib/story";
import type { Chapter, Note, Place, Subject } from "@/lib/types";
import { updateSettings, useSettings } from "@/lib/use-settings";
import type { GuideState } from "@/lib/use-guide";
import type { Fact } from "../FactList";
import { GuideOffer } from "../GuideOffer";
import { Backdrop } from "../Backdrop";
import { LooksMenu } from "./LooksMenu";
import { BackArrow, midway, type Pick, type StoryTab } from "./parts";
import { StoryDetail } from "./StoryDetail";
import { StoryList } from "./StoryList";
import { StoryNotes } from "./StoryNotes";
import "./story.css";

const TABS: { id: StoryTab; label: string }[] = [
  { id: "people", label: "Characters" },
  { id: "places", label: "Places" },
  { id: "story", label: "Story so far" },
];

export interface StoryStart {
  tab: StoryTab;
  id?: string;
  /** What was looked at before it, for going back. */
  trail?: Pick[];
}

interface Props {
  bookId: string;
  chapters: Chapter[];
  marker: Place;
  /** The page being read. */
  place: Place;
  state: GuideState;
  notes: Note[];
  /** What to call each chapter. */
  names: string[];
  /** What to open with. */
  start: StoryStart;
  /** Told what's showing, and its name, so that leaving from it can lead back to it. */
  onShow: (showing: StoryStart, name: string) => void;
  onClose: () => void;
  onOpenFact: (fact: Fact) => void;
  onOpenNote: (note: Note) => void;
  onGoToChapter: (chapter: number) => void;
  onAsk: (question: string) => void;
}

/** People, places and the story so far, over the top of the book so that closing it leaves the page as it was. */
export function StoryScreen(props: Props) {
  const { bookId, chapters, marker, place, state, notes, names, start, onShow, onClose } = props;
  const { guide } = state;
  const settings = useSettings();
  const [tab, setTab] = useState(start.tab);
  const [picks, setPicks] = useState<Partial<Record<StoryTab, string>>>(start.id ? { [start.tab]: start.id } : {});
  const [query, setQuery] = useState("");
  /** What was looked at before this, oldest first. */
  const [trail, setTrail] = useState<Pick[]>(start.trail ?? []);
  /** Whether a phone is showing what's chosen, rather than the list. */
  const [reading, setReading] = useState(start.id !== undefined);
  const told = useMemo(() => tell(guide, chapters, marker, names), [guide, chapters, marker, names]);
  const chapterLabel = (chapter: number) => shortName(names[chapter] ?? "");
  const order = tab === "places" ? settings.placeOrder : settings.peopleOrder;

  // Something chosen can go if the marker moves back, and nothing is chosen to begin with.
  const known: Record<StoryTab, string[]> = {
    people: told.people.map((p) => p.id),
    places: told.places.map((p) => p.id),
    story: told.chapters.map((c) => String(c.index)),
  };
  const first =
    tab === "story"
      ? known.story.at(-1)
      : arrange(tab === "people" ? told.people : told.places, order)[0]?.items[0]?.id;
  const id = known[tab].includes(picks[tab] ?? "") ? picks[tab] : first;

  const nameOf = ({ tab, id }: Pick) =>
    tab === "story"
      ? chapterLabel(Number(id))
      : midway((tab === "people" ? told.people : told.places).find((e) => e.id === id)?.name ?? "");
  const before = trail.filter((p) => known[p.tab].includes(p.id)).at(-1);

  /** Goes back to whatever was looked at before this. Says whether there was anything. */
  function step(): boolean {
    if (!before) return false;
    setTrail(trail.slice(0, trail.lastIndexOf(before)));
    setTab(before.tab);
    setPicks({ ...picks, [before.tab]: before.id });
    setQuery("");
    setReading(true);
    return true;
  }

  const back = useBack(onClose, () => setReading(false), step);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => root.current?.focus(), []);
  useEffect(() => {
    if (id) onShow({ tab, id, trail }, nameOf({ tab, id }));
  });

  /** Remembers what's showing before something else does. A phone's list covers it, so there it's over with. */
  function leave() {
    const seen = reading || window.matchMedia("(min-width: 768px)").matches;
    setTrail(seen && id ? [...trail, { tab, id }] : []);
  }
  function pick(next: Pick) {
    if (next.tab !== tab || next.id !== id) leave();
    if (next.tab !== tab) setQuery("");
    setTab(next.tab);
    setPicks({ ...picks, [next.tab]: next.id });
    if (!reading) {
      setReading(true);
      back.step();
    }
  }
  function show(next: StoryTab) {
    if (next !== tab) leave();
    setTab(next);
    setQuery("");
    back.list();
    setReading(false);
  }

  const about = (subject: Subject) => {
    if (subject.kind === "chapter") {
      return notes.filter((n) => n.about?.kind === "chapter" && n.about.chapter === subject.chapter);
    }
    const entry = (subject.kind === "character" ? told.people : told.places).find((e) => e.name === subject.name);
    return entry ? notes.filter((n) => mentions(n, entry, "full")) : [];
  };
  const subjectOf = ({ tab, id }: Pick): Subject | null => {
    if (tab === "story") return { kind: "chapter", chapter: Number(id) };
    const entry = (tab === "people" ? told.people : told.places).find((e) => e.id === id);
    return entry ? { kind: entry.kind, name: entry.name } : null;
  };

  return (
    <div
      ref={root}
      role="dialog"
      aria-modal
      aria-label="Story world"
      tabIndex={-1}
      className="fixed inset-0 z-30 flex flex-col bg-shell outline-none"
    >
      <header className="z-10 grid shrink-0 grid-cols-[1fr_auto] items-center border-b border-line bg-panel px-4 md:h-15 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] md:px-6">
        <div className="flex min-w-0 items-center md:pr-4">
          {before && (
            <button
              className="btn-text mr-2.5 inline-flex min-h-11 min-w-0 items-center gap-2.5 max-md:hidden"
              onClick={step}
            >
              <BackArrow />
              <span className="truncate">Back to {nameOf(before)}</span>
            </button>
          )}
          <button
            className={`btn-text inline-flex min-h-11 shrink-0 items-center gap-2.5 ${
              before
                ? "md:font-medium md:text-muted md:before:mr-1 md:before:h-5.5 md:before:w-px md:before:bg-line"
                : ""
            }`}
            onClick={onClose}
          >
            <span className={before ? "md:hidden" : ""}>
              <BackArrow />
            </span>
            {before ? (
              <>
                <span className="md:hidden">Back to the page</span>
                <span className="max-md:hidden">Return to the book</span>
              </>
            ) : (
              "Back to the page"
            )}
          </button>
        </div>
        <nav
          aria-label="People, places and story"
          className="flex self-stretch max-md:col-span-2 max-md:row-start-2 max-md:h-11.5 max-md:*:flex-1"
        >
          {TABS.map(({ id, label }) => (
            <button
              key={id}
              aria-current={id === tab ? "page" : undefined}
              onClick={() => show(id)}
              className={`relative px-5.5 font-semibold whitespace-nowrap max-md:px-2 transition-colors -outline-offset-3 hover:text-leaf ${
                id === tab
                  ? "text-leaf after:absolute after:inset-x-3.5 after:bottom-0 after:h-[3px] after:rounded-t-[3px] after:bg-leaf"
                  : "text-muted"
              }`}
            >
              {label}
            </button>
          ))}
        </nav>
        <div className="flex items-center gap-3.5 justify-self-end max-md:py-1">
          <span className="text-[15px] whitespace-nowrap text-muted max-md:hidden">
            Read to {chapterLabel(marker.chapter)}
          </span>
          <LooksMenu />
        </div>
      </header>
      <GuideOffer wide state={state} chapterTitle={chapterLabel} />
      {state.catchingUp && (
        <p role="status" className="border-b border-line bg-notice px-4 py-2.5 md:text-center">
          Updating your guide: {state.progress.done} of {state.progress.needed} parts read
        </p>
      )}

      <div className="relative isolate min-h-0 flex-1 md:px-[clamp(2rem,7.8vw,6.25rem)] md:pt-5.5 md:pb-6.5">
        <div className="absolute inset-0 -z-1 max-md:opacity-50">
          <Backdrop column={860} sheet={false} />
        </div>
        <div className="relative mx-auto h-full max-w-[1180px] overflow-hidden md:grid md:grid-cols-[minmax(0,46fr)_minmax(0,54fr)] md:rounded-xl md:border md:border-line md:bg-panel md:shadow-[0_18px_44px_-22px_rgb(10_30_20/0.45)]">
          <StoryList
            key={tab}
            tab={tab}
            picked={id ?? ""}
            told={told}
            guide={guide}
            noted={(p) => {
              const subject = subjectOf(p);
              return subject !== null && about(subject).length > 0;
            }}
            chapterLabel={chapterLabel}
            chapterTitle={(chapter) => names[chapter] ?? ""}
            order={order}
            onOrder={(next) => updateSettings(tab === "places" ? { placeOrder: next } : { peopleOrder: next })}
            query={query}
            onQuery={setQuery}
            onPick={pick}
          />
          <section
            aria-label="Details"
            className={`min-h-0 bg-panel max-md:absolute max-md:inset-0 max-md:transition-[translate,visibility] max-md:duration-300 motion-reduce:transition-none ${
              reading ? "" : "max-md:invisible max-md:translate-x-full"
            }`}
          >
            <div key={`${tab}:${id}`} className="h-full overflow-y-auto overscroll-contain [scrollbar-width:thin]">
              <div className="story-page px-4.5 pt-2 pb-8 md:px-10 md:pt-7.5">
                <button
                  className="btn-text mb-1.5 inline-flex min-h-11 items-center gap-2.5 md:hidden"
                  onClick={() => {
                    if (step()) return;
                    back.list();
                    setReading(false);
                  }}
                >
                  <BackArrow />
                  {before ? `Back to ${nameOf(before)}` : TABS.find((t) => t.id === tab)!.label}
                </button>
                {id && (
                  <StoryDetail
                    pick={{ tab, id }}
                    told={told}
                    guide={guide}
                    chapterLabel={chapterLabel}
                    onPick={pick}
                    onFollow={(name) => {
                      show("story");
                      setQuery(name);
                    }}
                    onOpenFact={props.onOpenFact}
                    onGoToChapter={props.onGoToChapter}
                    onAsk={props.onAsk}
                    notes={(subject, name) => (
                      <StoryNotes
                        bookId={bookId}
                        about={subject}
                        name={name}
                        notes={about(subject)}
                        place={place}
                        chapterLabel={chapterLabel}
                        onOpenNote={props.onOpenNote}
                      />
                    )}
                  />
                )}
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

/**
 * Lets the browser's own back button, or a swipe on a phone, leave this screen instead of the book. On a
 * phone, what's chosen covers the list, so going back from there shows the list first. Before either, it goes
 * back through what has been looked at.
 */
function useBack(onClose: () => void, onList: () => void, onStep: () => boolean) {
  /** Steps added to the browser's history. */
  const depth = useRef(0);
  /** Whether the next step back was made here, rather than by the reader. */
  const own = useRef(false);
  const shown = useRef(false);
  const act = useRef({ onClose, onList, onStep });
  useEffect(() => {
    act.current = { onClose, onList, onStep };
  });
  useEffect(() => {
    shown.current = true;
    // Effects run twice in development, but only one step should be added.
    if (depth.current === 0) {
      window.history.pushState(null, "");
      depth.current = 1;
    }
    const onPop = () => {
      if (own.current || depth.current === 0) {
        own.current = false;
        return;
      }
      if (act.current.onStep()) {
        // There may be more to go back through, so the step just used up is needed again.
        window.history.pushState(null, "");
        return;
      }
      depth.current--;
      if (depth.current === 0) act.current.onClose();
      else act.current.onList();
    };
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("popstate", onPop);
      shown.current = false;
      // However this closed, the steps it added go with it.
      setTimeout(() => {
        if (shown.current || depth.current === 0) return;
        window.history.go(-depth.current);
        depth.current = 0;
      });
    };
  }, []);
  return {
    /** What's chosen now covers the list, on a phone. */
    step() {
      if (window.matchMedia("(min-width: 768px)").matches || depth.current !== 1) return;
      window.history.pushState(null, "");
      depth.current = 2;
    },
    /** The list is showing again. */
    list() {
      if (depth.current !== 2) return;
      depth.current = 1;
      own.current = true;
      window.history.back();
    },
  };
}
