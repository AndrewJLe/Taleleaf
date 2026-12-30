"use client";

import { type CSSProperties, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { COLORS } from "@/lib/colors";
import { Typed, typingTime } from "../Typed";
import { Book, HEIGHT, Page, RIGHT, WIDTH } from "./Book";
import { cardFor, type Piece, QUESTION, TOUR, type WhoId } from "./pages";
import { READINGS, type Source, useTour } from "./use-tour";
import "./tour.css";

/** How long the leaf is in the air before the guide starts to write, in milliseconds. */
const FLIGHT = 620;
const TITLE = "The Hound of the Baskervilles";

/** What's being looked at: a name on the page, someone in the guide, or the word that can be looked up. */
type Open = { word: number } | { met: WhoId } | "define" | null;

/**
 * The front page's book. It reads three pages of the sample aloud, as it were, while the guide keeps up beside it.
 * Each thing the guide learns is carried over by a leaf, from the very words that say so.
 */
export function BookTour({ onKeepReading, opening }: { onKeepReading: () => void; opening: boolean }) {
  const [open, setOpen] = useState<Open>(null);
  const tour = useTour(open !== null);
  const { book, page, words, turning, visit, calm, ended, running, learned } = tour;
  const [traced, setTraced] = useState<Source | null>(null);
  const [flight, setFlight] = useState<{ key: string; source: Source; style: CSSProperties } | null>(null);

  const go = (to: number) => {
    setOpen(null);
    setTraced(null);
    setFlight(null);
    tour.go(to);
  };

  // A leaf goes from the words to where the guide will write.
  useLayoutEffect(() => {
    if (learned === null) return;
    const frame = book.current!;
    const from = frame.querySelector(`[data-word="${READINGS[page]!.sources[learned]!.last}"]`);
    const to = frame.querySelector(`[data-learned="${learned}"]`);
    if (!from || !to) return;
    const box = frame.getBoundingClientRect();
    const [a, b] = [from.getBoundingClientRect(), to.getBoundingClientRect()];
    const x = a.left + a.width / 2 - box.left;
    const y = a.top + a.height / 2 - box.top;
    setFlight({
      key: `${visit}-${learned}`,
      source: learned,
      style: {
        left: x,
        top: y,
        "--dx": `${b.left + 14 - box.left - x}px`,
        "--dy": `${b.top + 14 - box.top - y}px`,
      } as CSSProperties,
    });
  }, [book, learned, page, visit]);
  const flying = flight?.key;
  useEffect(() => {
    if (!flying) return;
    const timer = setTimeout(() => setFlight(null), 1500);
    return () => clearTimeout(timer);
  }, [flying]);

  // Anywhere else puts a card or the menu away.
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !(e.target as Element).closest?.("[data-tour-open]")) {
        window.getSelection()?.removeAllRanges();
        setOpen(null);
      }
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", away);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", away);
    };
  }, [open]);

  // Highlighting the word with a mouse, even if the drag ends off the page.
  const reached = READINGS[page]!.paragraphs.flat().find((p) => p.define)!.n <= words && turning === null;
  useEffect(() => {
    const check = () => {
      const selection = window.getSelection();
      const word = book.current?.querySelector("[data-define]");
      if (reached && word && selection && !selection.isCollapsed && selection.containsNode(word, true)) lookUp(word);
    };
    const lookUp = (word: Element) => {
      selectWord(word);
      setOpen("define");
    };
    document.addEventListener("pointerup", check);
    return () => document.removeEventListener("pointerup", check);
  }, [book, reached]);

  const forward = turning !== null && turning > page;
  // The page underneath shows before the one on top has finished turning.
  const left = turning !== null && !forward ? turning : page;
  const right = forward ? turning : page;
  const toShow = turning ?? page;
  const lit = traced ?? flight?.source ?? null;

  const over = (next: Open) => ({
    onPointerEnter: (e: React.PointerEvent) => e.pointerType === "mouse" && setOpen(next),
    onPointerLeave: (e: React.PointerEvent) => e.pointerType === "mouse" && setOpen(null),
    onFocus: () => setOpen(next),
    onBlur: () => setOpen(null),
    onClick: () => setOpen(next),
  });

  return (
    <section aria-label={`How the guide works, on three pages of ${TITLE}`} className="tour">
      <div ref={book} className="tour-frame" data-turning={turning !== null || undefined}>
        <Book />
        <div className="tour-page tour-text">
          {/* On a phone the page is as tall as the longest of the three, so that nothing below it moves. */}
          {TOUR.map(({ title }, i) => (
            <div key={i} className="tour-sizer" aria-hidden>
              <Heading />
              {title && <p className="mt-5 -mb-0.5 text-[23px] leading-snug">{title}</p>}
              <div className="tour-words">
                {READINGS[i]!.paragraphs.map((pieces, j) => (
                  <div key={j}>{pieces.map((p) => `${p.before}${p.text}${p.after}`).join(" ")}</div>
                ))}
              </div>
            </div>
          ))}
          <div className="tour-shown">
            <Heading />
            <Text
              key={left === page ? visit : -1}
              page={left}
              words={left === page ? words : 0}
              lit={turning === null ? lit : null}
              open={open}
              over={over}
              onDefine={(word) => {
                selectWord(word);
                setOpen("define");
              }}
            />
          </div>
        </div>
        <div className="tour-page tour-guide">
          <div className="tour-sizer" aria-hidden inert>
            <GuidePage page={TOUR.length - 1} words={Infinity} typed={false} asking open={null} />
          </div>
          <div className="tour-shown">
            <GuidePage
              key={right === page ? visit : -1}
              page={right}
              words={right === page ? words : 0}
              typed={!calm}
              asking={ended}
              open={open}
              over={over}
              onTrace={setTraced}
            />
          </div>
        </div>
        <div className="tour-shade" style={{ clipPath: `path("${RIGHT}")` }} aria-hidden>
          <svg viewBox="0 0 470 470">
            <use href="#leaf-branch" />
          </svg>
        </div>
        {flight && (
          <div key={flight.key} className="tour-leaf" style={flight.style} aria-hidden>
            <div>
              <svg width="40" height="43" viewBox="-62 -108 124 134">
                <use href="#leaf-lf0" className="leaf-tp" />
              </svg>
            </div>
          </div>
        )}
        {turning !== null && (
          <div className="tour-turn" data-back={!forward || undefined} aria-hidden inert>
            <div>
              <Page right />
              <div className="tour-page tour-guide">
                <GuidePage
                  page={forward ? page : turning}
                  words={forward ? Infinity : 0}
                  typed={false}
                  asking={false}
                  open={null}
                />
              </div>
            </div>
            <div>
              <Page />
              <div className="tour-page tour-text">
                <Heading />
                <Text page={forward ? turning : page} words={forward ? 0 : words} lit={null} open={null} />
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="tour-controls">
        <p className="text-[15px] text-muted">
          <span className="pointer-coarse:hidden">Point at a name, or highlight the dotted word.</span>
          <span className="hidden pointer-coarse:inline">Tap a name, or the dotted word.</span>
        </p>
        <div className="flex items-center gap-1.5">
          <Arrow label="Previous page" disabled={toShow === 0} onClick={() => go(page - 1)} d="M15 5l-7 7 7 7" />
          {TOUR.map((_, i) => (
            <button
              key={i}
              type="button"
              aria-label={`Page ${i + 1} of ${TOUR.length}`}
              aria-current={i === toShow ? "page" : undefined}
              className="tour-progress"
              onClick={() => i !== page && go(i)}
            >
              <span>
                <span
                  style={{
                    width: `${i < toShow ? 100 : i > toShow || turning !== null ? 0 : (words / READINGS[i]!.length) * 100}%`,
                  }}
                />
              </span>
            </button>
          ))}
          <Arrow
            label="Next page"
            disabled={toShow === TOUR.length - 1}
            onClick={() => go(page + 1)}
            d="M9 5l7 7-7 7"
          />
        </div>
        <div className="flex items-center gap-1">
          {!ended && !calm && (
            <button type="button" className="tour-button" onClick={() => tour.setRunning(!running)}>
              <svg width="13" height="14" viewBox="0 0 12 14" fill="currentColor" aria-hidden>
                <path d={running ? "M1 0h3v14H1zM8 0h3v14H8z" : "M1 0l11 7-11 7z"} />
              </svg>
              {running ? "Pause" : "Play"}
            </button>
          )}
          <button type="button" className="tour-button" onClick={() => go(0)}>
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden
            >
              <path d="M4 12a8 8 0 1 0 2.6-5.9L4 8.5M4 3.5v5h5" />
            </svg>
            Restart
          </button>
          {ended && (
            <button type="button" className="tour-keep btn-main ml-1 px-5" disabled={opening} onClick={onKeepReading}>
              {opening ? "Opening…" : "Keep reading"}
            </button>
          )}
        </div>
      </div>
    </section>
  );
}

const Heading = () => (
  <p className="flex justify-between gap-3 text-[15px] text-muted">
    <span className="font-serif italic">{TITLE}</span>
    <span className="shrink-0">Chapter I</span>
  </p>
);

function Arrow({ label, disabled, onClick, d }: { label: string; disabled: boolean; onClick: () => void; d: string }) {
  return (
    <button type="button" aria-label={label} disabled={disabled} className="tour-button px-0!" onClick={onClick}>
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        <path d={d} />
      </svg>
    </button>
  );
}

function selectWord(word: Element) {
  const range = document.createRange();
  range.selectNodeContents(word);
  const selection = window.getSelection()!;
  selection.removeAllRanges();
  selection.addRange(range);
}

type Over = (next: Open) => Record<string, unknown>;

/** A page of the book, as far as it's been read. */
function Text({
  page,
  words,
  lit,
  open,
  over,
  onDefine,
}: {
  page: number;
  words: number;
  lit: Source | null;
  open: Open;
  over?: Over;
  onDefine?: (word: Element) => void;
}) {
  const { title, word } = TOUR[page]!;
  const { paragraphs, sources } = READINGS[page]!;
  const source = lit === null ? null : sources[lit]!;

  const inside = (piece: Piece, read: boolean) => {
    if (piece.who) {
      const on = open !== null && typeof open === "object" && "word" in open && open.word === piece.n;
      return (
        <span className="tour-anchor" data-tour-open>
          <button
            type="button"
            className="tour-name"
            data-on={on || undefined}
            tabIndex={read && over ? undefined : -1}
            aria-expanded={on}
            {...(read && over?.({ word: piece.n }))}
          >
            {piece.text}
          </button>
          {on && <Card who={piece.who} page={page} />}
        </span>
      );
    }
    if (piece.define) {
      const on = open === "define";
      return (
        <span className="tour-anchor" data-tour-open>
          <span
            role="button"
            tabIndex={read && over ? 0 : -1}
            aria-expanded={on}
            aria-label={`${piece.text}. Look it up`}
            className="tour-define"
            data-define
            data-on={on || undefined}
            onClick={(e) => read && onDefine?.(e.currentTarget)}
            onKeyDown={(e) => {
              if (!read || (e.key !== "Enter" && e.key !== " ")) return;
              e.preventDefault();
              onDefine?.(e.currentTarget);
            }}
          >
            {piece.text}
          </span>
          {on && <DefineMenu {...word} />}
        </span>
      );
    }
    return piece.text;
  };

  return (
    <>
      {title && <h2 className="mt-5 -mb-0.5 text-center font-serif text-[23px] leading-snug font-medium">{title}</h2>}
      <div className="tour-words">
        {paragraphs.map((pieces, i) => (
          // Not a <p>, as cards open inside it.
          <div key={i}>
            {pieces.map((piece) => {
              const read = piece.n <= words;
              return (
                <span
                  key={piece.n}
                  data-word={over && piece.n}
                  data-read={read || undefined}
                  data-lit={(read && source && piece.n >= source.first && piece.n <= source.last) || undefined}
                  className="tour-word"
                >
                  {piece.before}
                  {inside(piece, read)}
                  {piece.after}{" "}
                </span>
              );
            })}
          </div>
        ))}
      </div>
    </>
  );
}

/** What the guide knows by this point on a page. */
function GuidePage({
  page,
  words,
  typed,
  asking,
  open,
  over,
  onTrace,
}: {
  page: number;
  words: number;
  /** Whether new things are typed out, rather than simply there. */
  typed: boolean;
  asking: boolean;
  open: Open;
  over?: Over;
  onTrace?: (source: Source | null) => void;
}) {
  const { facts, story, met } = TOUR[page]!;
  const { sources } = READINGS[page]!;
  const knows = (source: Source) => words >= sources[source]!.last;
  const before = TOUR[page - 1]?.story.text;
  return (
    <>
      <h3 className="tour-heading">What’s happened</h3>
      <p className="tour-story" data-learned={over && facts.length}>
        {before && <span className="text-muted">{before} </span>}
        {knows(facts.length) && <Told text={story.text} typed={typed} lit />}
      </p>
      <h3 className="tour-heading">New on this page</h3>
      <ul className="tour-facts">
        {facts.map(({ who, name, text }, i) => {
          const { letters, place } = cardFor(who, page);
          return (
            <li
              key={i}
              data-learned={over && i}
              data-known={knows(i) || undefined}
              data-typed={typed || undefined}
              onPointerEnter={(e) => e.pointerType === "mouse" && knows(i) && onTrace?.(i)}
              onPointerLeave={() => onTrace?.(null)}
            >
              <Initials letters={letters} place={place} />
              <div>
                <p className="font-serif text-[17px] leading-snug font-semibold">{name}</p>
                <p className="tour-fact">{knows(i) && <Told text={text} typed={typed} />}</p>
              </div>
            </li>
          );
        })}
      </ul>
      {asking && page === TOUR.length - 1 && (
        <div className="tour-ask" role="status">
          <p className="font-semibold">
            <Told text={QUESTION.asked} typed={typed} after={250} byHand />
          </p>
          <p className="font-serif leading-snug">
            <Told text={QUESTION.answer} typed={typed} after={250 + typingTime(QUESTION.asked) + 650} />
          </p>
        </div>
      )}
      <div className="tour-met">
        <h3 className="tour-heading">Met so far</h3>
        <ul className="tour-people">
          {met
            // On the first page they're met one at a time.
            .filter((id) => page > 0 || knows(facts.findIndex((f) => f.who === id)))
            .map((id) => {
              const { letters, short, place } = cardFor(id, page);
              const on = open !== null && typeof open === "object" && "met" in open && open.met === id;
              return (
                <li key={id} className="tour-anchor" data-tour-open>
                  <button
                    type="button"
                    className="tour-person"
                    aria-expanded={on}
                    tabIndex={over ? undefined : -1}
                    {...over?.({ met: id })}
                  >
                    <Initials letters={letters} place={place} />
                    {short}
                  </button>
                  {on && <Card who={id} page={page} above />}
                </li>
              );
            })}
        </ul>
      </div>
    </>
  );
}

/** Something the guide says, typed out as it's learned. */
function Told({
  text,
  typed,
  lit = false,
  after = FLIGHT,
  byHand = false,
}: {
  text: string;
  typed: boolean;
  lit?: boolean;
  after?: number;
  /** Typed by the reader, who's slower. */
  byHand?: boolean;
}) {
  const [done, setDone] = useState(!typed);
  const shown = (
    <span className="box-decoration-clone" data-tour-lit={lit ? (done ? "done" : "typing") : undefined}>
      {done ? text : <Typed text={text} on done={false} ai={!byHand} after={after} onDone={() => setDone(true)} />}
    </span>
  );
  if (done) return shown;
  return (
    <>
      <span className="sr-only">{text}</span>
      <span aria-hidden>{shown}</span>
    </>
  );
}

const Initials = ({ letters, place }: { letters: string; place: boolean }) => (
  <span aria-hidden className="tour-initials" data-place={place || undefined}>
    {letters}
  </span>
);

/** Keeps something under some words inside the book, moving it sideways as needed. */
function Beside({ above = false, className, children }: { above?: boolean; className: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = box.current!;
    el.style.translate = "";
    const frame = el.closest(".tour-frame")!.getBoundingClientRect();
    const { left, right } = el.getBoundingClientRect();
    const over = Math.max(0, right - frame.right + 14);
    el.style.translate = `${Math.max(frame.left + 14 - left, -over)}px 0`;
  }, []);
  return (
    <div ref={box} className={`tour-beside ${className}`} data-above={above || undefined}>
      {children}
    </div>
  );
}

function Card({ who, page, above }: { who: WhoId; page: number; above?: boolean }) {
  const { letters, name, role, place, facts } = cardFor(who, page);
  return (
    <Beside above={above} className="tour-card">
      <div className="flex items-center gap-3">
        <Initials letters={letters} place={place} />
        <div>
          <p className="font-serif text-lg leading-tight font-semibold">{name}</p>
          <p className="text-[15px] text-muted">{role}</p>
        </div>
      </div>
      <ul className="mt-3 space-y-2 border-t border-line pt-3">
        {facts.map((fact) => (
          <li key={fact}>{fact}</li>
        ))}
      </ul>
    </Beside>
  );
}

/** The reader's own menu for selected words, with only the part that works here. */
function DefineMenu({ word, part, meaning }: { word: string; part: string; meaning: string }) {
  const [on, setOn] = useState(false);
  return (
    <Beside className="tour-menu">
      <div className="flex min-h-13 items-center px-2">
        <span className="tour-off" aria-hidden>
          {COLORS.map((color) => (
            <span key={color} data-color={color} className="mark-dot mx-1 size-[23px] rounded-full border-2" />
          ))}
          <span className="mx-1.5 h-[26px] w-px bg-line" />
          <span className="px-2">Note</span>
          <span className="px-2 max-sm:hidden">Add to…</span>
        </span>
        <button type="button" className="tour-look" aria-expanded={on} onClick={() => setOn(true)}>
          Define
        </button>
        <span className="tour-off px-2" aria-hidden>
          Ask
        </span>
      </div>
      {on && (
        <div role="status" className="border-t border-line px-4.5 pt-3.5 pb-4">
          <p className="font-serif text-xl leading-tight font-semibold">{word}</p>
          <p className="text-muted italic">{part}</p>
          <p className="mt-1.5 font-serif text-[17px]">{meaning}</p>
          <p className="mt-2 text-sm text-muted">From Wiktionary</p>
        </div>
      )}
    </Beside>
  );
}
