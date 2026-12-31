"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { sentencesFrom } from "./sentences";
import { chapterText } from "./text";
import type { Chapter, Place } from "./types";
import { useAwake } from "./use-awake";

const KEY = "taleleaf:listening";
export const SPEEDS = [0.8, 1, 1.2, 1.5, 1.8, 2] as const;
/** How many minutes the sleep timer can be set for. */
export const SLEEPS = [5, 10, 15, 30, 45, 60] as const;
const MINUTE = 60_000;
/** How long the last sentence gets to finish once the sleep timer has run out. */
const LAST_WORDS = 30_000;

interface Choices {
  speed: number;
  voice: string;
  /** Whether to stop at the end of the chapter rather than carry on. */
  stop: boolean;
}

function readChoices(): Choices {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Choices>;
    return {
      speed: SPEEDS.find((s) => s === saved.speed) ?? 1,
      voice: typeof saved.voice === "string" ? saved.voice : "",
      stop: saved.stop === true,
    };
  } catch {
    return { speed: 1, voice: "", stop: false };
  }
}

export const canListen = () => typeof window !== "undefined" && "speechSynthesis" in window;

/** Reads the book aloud a sentence at a time, in one of the device's own voices. */
export function useListening(
  chapters: Chapter[],
  onSentence: (at: { chapter: number; start: number; end: number }) => void,
) {
  const [at, setAt] = useState<{ chapter: number; start: number; end: number } | null>(null);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  const [choices, setChoices] = useState<Choices>({ speed: 1, voice: "", stop: false });
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  /** Goes up whenever something else should be said, so that what was being said can't carry on. */
  const turn = useRef(0);
  useAwake(playing);

  /** Minutes left on the sleep timer, or null when it's off. */
  const [sleepIn, setSleepIn] = useState<number | null>(null);
  /** The sleep timer only runs while the book is being read: `left` is what it had at `since`. */
  const timer = useRef<{ left: number | null; since: number | null }>({ left: null, since: null });
  const timeLeft = useCallback(() => {
    const { left, since } = timer.current;
    return left === null || since === null ? left : left - (Date.now() - since);
  }, []);
  const setSleep = useCallback((minutes: number | null) => {
    const { since } = timer.current;
    timer.current = { left: minutes && minutes * MINUTE, since: since && Date.now() };
    setSleepIn(minutes);
  }, []);

  const tell = useRef(onSentence);
  useEffect(() => {
    tell.current = onSentence;
  });

  useEffect(() => {
    if (!canListen()) return;
    const load = () => {
      const all = speechSynthesis.getVoices();
      const language = navigator.language.slice(0, 2);
      // Voices for a book's language aren't known, so English ones and the device's own come first.
      const rank = (v: SpeechSynthesisVoice) => (v.lang.startsWith("en") ? 0 : v.lang.startsWith(language) ? 1 : 2);
      setVoices([...all].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name)));
    };
    load();
    setChoices(readChoices());
    speechSynthesis.addEventListener("voiceschanged", load);
    return () => {
      speechSynthesis.removeEventListener("voiceschanged", load);
      turn.current++;
      speechSynthesis.cancel();
    };
  }, []);

  const speak = useCallback(
    (place: Place, using: Choices) => {
      const mine = ++turn.current;
      speechSynthesis.cancel();
      const text = chapterText(chapters[place.chapter]!);
      const [span] = sentencesFrom(text, place.offset);
      if (!span) {
        const next = place.chapter + 1;
        if (using.stop || !chapters[next]) return setPlaying(false);
        return speak({ chapter: next, offset: 0 }, using);
      }
      const now = { chapter: place.chapter, ...span };
      setAt(now);
      setPlaying(true);
      setFailed(false);
      tell.current(now);
      const said = new SpeechSynthesisUtterance(text.slice(span.start, span.end).replace(/[\u2060\u00ad\u200b]/g, ""));
      said.rate = using.speed;
      const voice = speechSynthesis.getVoices().find((v) => v.voiceURI === using.voice);
      if (voice) {
        said.voice = voice;
        said.lang = voice.lang;
      }
      said.onend = () => {
        if (mine !== turn.current) return;
        const left = timeLeft();
        if (left !== null && left <= 0) {
          setSleep(null);
          return setPlaying(false);
        }
        speak({ chapter: place.chapter, offset: span.end }, using);
      };
      said.onerror = (e) => {
        if (mine !== turn.current || e.error === "interrupted" || e.error === "canceled") return;
        setPlaying(false);
        setFailed(true);
      };
      speechSynthesis.speak(said);
    },
    [chapters, setSleep, timeLeft],
  );

  const pause = useCallback(() => {
    turn.current++;
    speechSynthesis.cancel();
    setPlaying(false);
  }, []);

  useEffect(() => {
    if (!playing) return;
    timer.current.since = Date.now();
    const tick = setInterval(() => {
      const left = timeLeft();
      if (left === null) return;
      if (left > -LAST_WORDS) return setSleepIn(Math.max(1, Math.ceil(left / MINUTE)));
      // The voice should have come to the end of its sentence by now.
      setSleep(null);
      pause();
    }, 1000);
    return () => {
      clearInterval(tick);
      timer.current = { left: timeLeft(), since: null };
    };
  }, [playing, pause, setSleep, timeLeft]);

  function choose(change: Partial<Choices>) {
    const next = { ...choices, ...change };
    setChoices(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      // It lasts until the page is closed.
    }
    if (playing && at) speak({ chapter: at.chapter, offset: at.start }, next);
  }

  /** The sentence before this one, or the chapter's first. */
  const before = useMemo(() => {
    if (!at) return null;
    const all = sentencesFrom(chapterText(chapters[at.chapter]!), 0);
    return all[Math.max(0, all.findIndex((s) => s.start === at.start) - 1)] ?? null;
  }, [at, chapters]);

  return {
    at,
    playing,
    failed,
    voices,
    choices,
    choose,
    sleepIn,
    setSleep,
    start: (place: Place) => speak(place, choices),
    pause,
    resume: () => at && speak({ chapter: at.chapter, offset: at.start }, choices),
    next: () => at && speak({ chapter: at.chapter, offset: at.end }, choices),
    previous: () => at && before && speak({ chapter: at.chapter, offset: before.start }, choices),
    stop: () => {
      pause();
      setSleep(null);
      setAt(null);
    },
  };
}
