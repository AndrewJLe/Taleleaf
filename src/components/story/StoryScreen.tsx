"use client";

import { withChapter } from "@/lib/note-link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "@/lib/db";
import { addFolder, byRank, castScope, moveInto } from "@/lib/folders";
import { type GuideEntry, mentions, savedName, savedNames } from "@/lib/guide";
import { saveHeadline, saveLeaf, saveName } from "@/lib/headlines";
import { arrange, shortName, tell } from "@/lib/story";
import type { Chapter, Note, Place, Subject } from "@/lib/types";
import { updateSettings, useSettings } from "@/lib/use-settings";
import type { GuideState } from "@/lib/use-guide";
import type { Fact } from "../FactList";
import { GuideOffer } from "../GuideOffer";
import { Backdrop } from "../Backdrop";
import { ModuleBar } from "../ModuleBar";
import { PeopleIcon } from "../icons";
import { BackArrow, EVERYONE, midway, type Pick, type StoryTab } from "./parts";
import { StoryDetail } from "./StoryDetail";
import { StoryList } from "./StoryList";
import { StoryNotes } from "./StoryNotes";
import { WholeWeb } from "./WholeWeb";
import "./story.css";

const TABS: { id: StoryTab; label: string }[] = [
  { id: "people", label: "Characters" },
  { id: "places", label: "Places" },
  { id: "story", label: "Story so far" },
  { id: "web", label: "Web" },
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
  /** What to call the page being read. */
  hereLabel: string;
  /** What to open with. */
  start: StoryStart;
  /** Told what's showing, and its name, so that leaving from it can lead back to it. */
  onShow: (showing: StoryStart, name: string) => void;
  onClose: () => void;
  onOpenFact: (fact: Fact) => void;
  onOpenNote: (note: Note) => void;
  onGoToChapter: (chapter: number) => void;
  /** Goes to where someone or somewhere is first named. */
  onFirst: (entry: GuideEntry) => void;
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
  const [reading, setReading] = useState(start.id !== undefined && start.tab !== "web");
  /** Whether the web shows everyone, however many there are. */
  const [wholeCast, setWholeCast] = useState(false);
  const told = useMemo(() => tell(guide, chapters, marker, names), [guide, chapters, marker, names]);
  const chapterLabel = (chapter: number) => shortName(names[chapter] ?? "");
  const scope = castScope(bookId, tab === "places" ? "places" : "people");
  const saved = useLiveQuery(() => db.folders.where("scope").equals(scope).toArray(), [scope]);
  // Straight after a change of tab, these are still the other one's.
  const folders = useMemo(() => (saved ?? []).filter((f) => f.scope === scope).sort(byRank), [saved, scope]);
  const file = (entry: GuideEntry, folder: string | null, before: GuideEntry | null = null) =>
    void moveInto(folders, folder, savedNames(entry), before && savedNames(before));
  const order = tab === "places" ? settings.placeOrder : settings.peopleOrder;

  // Something chosen can go if the marker moves back, and nothing is chosen to begin with.
  const known: Record<StoryTab, string[]> = {
    people: told.people.map((p) => p.id),
    places: told.places.map((p) => p.id),
    story: told.chapters.map((c) => String(c.index)),
    web: [EVERYONE, ...told.people.map((p) => p.id)],
  };
  const first =
    tab === "story"
      ? known.story.at(-1)
      : tab === "web"
        ? EVERYONE
        : arrange(tab === "people" ? told.people : told.places, order)[0]?.items[0]?.id;
  const id = known[tab].includes(picks[tab] ?? "") ? picks[tab] : first;

  const nameOf = ({ tab, id }: Pick) =>
    tab === "story"
      ? chapterLabel(Number(id))
      : tab === "web"
        ? "the web"
        : midway((tab === "people" ? told.people : told.places).find((e) => e.id === id)?.name ?? "");
  const before = trail.filter((p) => known[p.tab].includes(p.id)).at(-1);

  /** Goes back to whatever was looked at before this, and says which tab that was in, if there was anything. */
  function step(): StoryTab | null {
    if (!before) return null;
    setTrail(trail.slice(0, trail.lastIndexOf(before)));
    setTab(before.tab);
    setPicks({ ...picks, [before.tab]: before.id });
    setQuery("");
    setReading(before.tab !== "web");
    return before.tab;
  }
  /** The same, from a button. The web is a phone's whole screen, like a list, with nothing over it. */
  function stepBack(): boolean {
    const to = step();
    if (to === "web") back.list();
    return to !== null;
  }

  const back = useBack(onClose, () => setReading(false), step);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => root.current?.focus(), []);
  const leaveNow = useRef(onClose);
  useEffect(() => {
    leaveNow.current = onClose;
  });
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      const writing = e.target instanceof Element && e.target.closest("textarea, input");
      if (e.key !== "Escape" || e.defaultPrevented || writing) return;
      // Whatever is open on top closes first.
      if (!document.querySelector("dialog[open], :popover-open")) leaveNow.current();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
  useEffect(() => {
    if (id) onShow({ tab, id, trail }, nameOf({ tab, id }));
  });

  /** Remembers what's showing before something else does. A phone's list covers it, so there it's over with. */
  function leave() {
    const seen = reading || tab === "web" || window.matchMedia("(min-width: 768px)").matches;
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
      return notes.filter((n) => withChapter(n, subject.chapter));
    }
    const entry = (subject.kind === "character" ? told.people : told.places).find((e) => savedName(e) === subject.name);
    return entry ? notes.filter((n) => mentions(n, entry, "full")) : [];
  };
  const subjectOf = ({ tab, id }: Pick): Subject | null => {
    if (tab === "web") return null;
    if (tab === "story") return { kind: "chapter", chapter: Number(id) };
    const entry = (tab === "people" ? told.people : told.places).find((e) => e.id === id);
    return entry ? { kind: entry.kind, name: savedName(entry) } : null;
  };

  return (
    <div
      ref={root}
      role="region"
      aria-label="Story world"
      data-over
      tabIndex={-1}
      className="fixed inset-0 top-15.25 z-30 flex flex-col bg-shell outline-none max-sm:bottom-14"
    >
      <ModuleBar icon={<PeopleIcon />} name="Story world" tabs={TABS} tab={tab} onTab={show} onClose={onClose}>
        {before && (
          <button
            className="btn-text mx-0 inline-flex min-h-10 min-w-0 items-center gap-2 max-lg:hidden"
            onClick={stepBack}
          >
            <BackArrow />
            <span className="truncate">{nameOf(before)}</span>
          </button>
        )}
      </ModuleBar>
      <GuideOffer wide state={state} chapterTitle={chapterLabel} />
      {state.catchingUp && (
        <p role="status" className="border-b border-line bg-notice px-4 py-2.5 md:text-center">
          Updating your guide: {state.progress.done} of {state.progress.needed} parts read
        </p>
      )}

      <div className="relative isolate min-h-0 flex-1 md:px-[clamp(1.5rem,7.8vw,6.25rem)] md:pt-4.5 md:pb-5.5">
        <div className="absolute inset-0 -z-1 max-md:opacity-50">
          <Backdrop column={860} sheet={false} />
        </div>
        <div
          className={`relative mx-auto h-full max-w-[1180px] overflow-hidden md:rounded-xl md:border md:border-line md:bg-panel md:shadow-[0_18px_44px_-22px_rgb(10_30_20/0.45)] ${
            tab === "web" ? "" : "md:grid md:grid-cols-[minmax(0,46fr)_minmax(0,54fr)]"
          }`}
        >
          {tab === "web" ? (
            <WholeWeb
              guide={guide}
              told={told}
              chosen={id ?? EVERYONE}
              onChoose={(web) => setPicks({ ...picks, web })}
              all={wholeCast}
              onAll={setWholeCast}
              chapterLabel={chapterLabel}
              onPick={pick}
            />
          ) : (
            <>
              <StoryList
                key={tab}
                folders={folders}
                onNewFolder={() => addFolder(scope, "New folder")}
                onFile={file}
                tab={tab}
                picked={id ?? ""}
                told={told}
                noted={(p) => {
                  const subject = subjectOf(p);
                  return subject !== null && about(subject).length > 0;
                }}
                chapterLabel={chapterLabel}
                chapterTitle={(chapter) => names[chapter] ?? ""}
                order={order}
                onOrder={(next) => updateSettings(tab === "places" ? { placeOrder: next } : { peopleOrder: next })}
                query={query}
                updating={state.catchingUp}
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
                        if (stepBack()) return;
                        back.list();
                        setReading(false);
                      }}
                    >
                      <BackArrow />
                      {before ? `Back to ${nameOf(before)}` : TABS.find((t) => t.id === tab)!.label}
                    </button>
                    {id && (
                      <StoryDetail
                        bookId={bookId}
                        pick={{ tab, id }}
                        told={told}
                        guide={guide}
                        chapters={chapters}
                        marker={marker}
                        folders={folders}
                        onFile={file}
                        onNewFolder={async (entry, name) => {
                          const folder = await addFolder(scope, name);
                          file(entry, null);
                          await moveInto([folder], folder.id, [savedName(entry)]);
                        }}
                        onHeadline={(entry, text) => void saveHeadline(bookId, entry, text)}
                        onRename={(entry, name) => void saveName(bookId, entry, name)}
                        onLeaf={(entry, look) => void saveLeaf(bookId, entry, look)}
                        onFirst={props.onFirst}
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
                            hereLabel={props.hereLabel}
                            chapterLabel={chapterLabel}
                            onOpenNote={props.onOpenNote}
                          />
                        )}
                      />
                    )}
                  </div>
                </div>
              </section>
            </>
          )}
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
function useBack(onClose: () => void, onList: () => void, onStep: () => StoryTab | null) {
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
      const to = act.current.onStep();
      if (to === "web" && depth.current === 2) {
        // Nothing covers the web, so that was the step for whatever did.
        depth.current = 1;
        return;
      }
      if (to) {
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
