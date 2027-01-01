"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { sayable } from "./narration";
import { useAwake } from "./use-awake";

/** Has to match the one in public/narrator/worker.js. */
const KEPT = "taleleaf-narrator-v1";
/** The size of what every voice needs, in bytes. Each voice adds its own. */
export const MODEL_SIZE = 125_459_790;
/** The voice the device comes with, which needs nothing fetched. */
export const DEVICE = "device";

/** Seconds of sound to have ready before starting, and before carrying on after running out. */
const HEAD_START = 1;
const CATCH_UP = 5;
/** Seconds to get ahead by before resting. */
const AHEAD = 60;
/** Seconds of quiet between stretches. */
const BREATH = 0.25;

type FromWorker =
  | { type: "progress"; loaded: number }
  | { type: "voice"; name: string; rate: number }
  | { type: "sound"; id: number; audio: Float32Array<ArrayBuffer> }
  | { type: "said"; id: number; took: number }
  | { type: "error"; message: string };

export interface Here {
  model: boolean;
  voices: string[];
}

const NOTHING: Here = { model: false, voices: [] };

/** Looks for what was fetched before, and clears away what an earlier version of this page left. */
async function lookForVoices(): Promise<Here> {
  if (!(await caches.has(KEPT))) return NOTHING;
  const cache = await caches.open(KEPT);
  const kept = await cache.keys();
  const old = kept.find((k) => k.url.endsWith("/voices.bin"));
  if (old) await cache.delete(old);
  const names = kept.map((k) => k.url.split("/").at(-1)!);
  return {
    // The biggest files come one after another, and this is the last.
    model: names.includes("mimi_decoder_int8.onnx"),
    voices: names.filter((n) => n.endsWith(".safetensors")).map((n) => n.replace(".safetensors", "")),
  };
}

export type NarratorState = "off" | "getting" | "starting" | "playing" | "catching-up" | "paused";

/** Reads stretches of text aloud in a voice made on this device. */
export function useNarrator(parts: string[]) {
  const [state, setState] = useState<NarratorState>("off");
  const [voice, setVoice] = useState<string | null>(null);
  const [part, setPart] = useState(0);
  const [loaded, setLoaded] = useState(0);
  const [error, setError] = useState<string | null>(null);
  /** How many seconds of sound are made in each second. Under 1, the voice can't keep up. */
  const [pace, setPace] = useState<number | null>(null);
  /** What's on this device already: the model that every voice needs, and the voices. Null until that's known. */
  const [here, setHere] = useState<Here | null>(null);
  useAwake(state !== "off" && state !== "paused");

  const worker = useRef<Worker | null>(null);
  const context = useRef<AudioContext | null>(null);
  const run = useRef(fresh(0));
  /** Goes up with each run, so that what's left of an earlier one can't be heard. */
  const turn = useRef(0);
  const live = useRef({ parts, state, voice });
  useEffect(() => {
    live.current = { parts, state, voice };
  });

  useEffect(() => {
    lookForVoices().then(setHere, () => setHere(NOTHING));
  }, []);

  const quiet = useCallback(() => {
    turn.current++;
    worker.current?.postMessage({ type: "stop" });
    for (const source of run.current.sources) source.stop();
    run.current = fresh(0);
    if ("speechSynthesis" in window) speechSynthesis.cancel();
  }, []);

  const ask = useCallback(() => {
    const now = run.current;
    const text = live.current.parts[now.asked];
    if (now.busy || text === undefined) return;
    now.busy = true;
    worker.current?.postMessage({ type: "say", id: turn.current * 10_000 + now.asked, text: sayable(text) });
  }, []);

  /** Lines sound up to play straight after what came before it. */
  const schedule = useCallback((audio: Float32Array<ArrayBuffer>, index: number) => {
    const now = run.current;
    const to = context.current!;
    const buffer = to.createBuffer(1, audio.length, now.rate);
    buffer.copyToChannel(audio, 0);
    const source = to.createBufferSource();
    source.buffer = buffer;
    source.connect(to.destination);
    const newPart = now.starts.at(-1)?.part !== index;
    const at = Math.max(to.currentTime + 0.05, now.next + (newPart && now.starts.length > 0 ? BREATH : 0));
    if (newPart) now.starts.push({ part: index, at });
    source.start(at);
    now.next = at + buffer.duration;
    now.sources.add(source);
    source.onended = () => now.sources.delete(source);
  }, []);

  const release = useCallback(() => {
    const now = run.current;
    const held = now.held.reduce((sum, h) => sum + h.audio.length / now.rate, 0);
    if (!now.flowing && held < now.need && now.asked < live.current.parts.length) return;
    now.flowing = true;
    for (const { audio, index } of now.held.splice(0)) schedule(audio, index);
  }, [schedule]);

  const fail = useCallback(
    (message: string) => {
      console.error("Narrator:", message);
      quiet();
      // Starting again from nothing is the surest way out, as the model may be half ready.
      worker.current?.terminate();
      worker.current = null;
      setState("off");
      setVoice(null);
      setError(message);
    },
    [quiet],
  );

  const start = useCallback(() => {
    if (worker.current) return worker.current;
    const made = new Worker("/narrator/worker.js", { type: "module" });
    made.onmessage = ({ data }: MessageEvent<FromWorker>) => {
      const now = run.current;
      if (data.type === "progress") setLoaded(data.loaded);
      else if (data.type === "error") fail(data.message);
      else if (data.type === "voice") {
        now.rate = data.rate;
        const { name } = data;
        setHere((was) => ({ model: true, voices: [...new Set([...(was?.voices ?? []), name])] }));
        if (live.current.state === "getting" && live.current.voice === name) setState("starting");
      } else if (Math.floor(data.id / 10_000) !== turn.current) return;
      else if (data.type === "sound") {
        now.made += data.audio.length / now.rate;
        now.held.push({ audio: data.audio, index: data.id % 10_000 });
        release();
      } else {
        now.took += data.took;
        now.busy = false;
        now.asked++;
        setPace(now.made / now.took);
        release();
        if (now.next - context.current!.currentTime < AHEAD) ask();
      }
    };
    made.onerror = (e) => fail(e.message || "The narrator couldn’t start.");
    worker.current = made;
    return made;
  }, [ask, fail, release]);

  useEffect(
    () => () => {
      quiet();
      worker.current?.terminate();
      worker.current = null;
      void context.current?.close();
      context.current = null;
    },
    [quiet],
  );

  /** Reads from a stretch on, in a voice. Has to come from a tap, or phones keep it silent. */
  function play(name: string, from: number) {
    quiet();
    setError(null);
    setVoice(name);
    setPart(from);
    setLoaded(0);
    setState(name === DEVICE || (here?.model && here.voices.includes(name)) ? "starting" : "getting");
    if (name === DEVICE) return speakPlainly(from);
    // Without this, an iPhone that's set to silent plays nothing.
    const session = (navigator as { audioSession?: { type: string } }).audioSession;
    if (session) session.type = "playback";
    context.current ??= new AudioContext();
    void context.current.resume();
    run.current = { ...fresh(from), rate: run.current.rate };
    start().postMessage({ type: "voice", name });
    ask();
  }

  function speakPlainly(index: number) {
    const mine = turn.current;
    const text = live.current.parts[index];
    if (text === undefined) return setState("off");
    setPart(index);
    const said = new SpeechSynthesisUtterance(sayable(text));
    said.lang = "en";
    said.onstart = () => mine === turn.current && setState("playing");
    said.onend = () => mine === turn.current && speakPlainly(index + 1);
    said.onerror = () => {
      if (mine !== turn.current) return;
      setState("off");
      setError("This device’s own voice isn’t working.");
    };
    speechSynthesis.speak(said);
  }

  /** Stops reading, or stops a download. What had arrived in full is kept. */
  function stop() {
    quiet();
    if (state === "getting") {
      worker.current?.terminate();
      worker.current = null;
      lookForVoices().then(setHere, () => {});
    }
    setState("off");
  }

  function pause() {
    if (voice === DEVICE) quiet();
    else void context.current?.suspend();
    setState("paused");
  }

  function resume() {
    if (!voice) return;
    if (voice === DEVICE) return play(voice, part);
    void context.current?.resume();
    setState(run.current.flowing ? "playing" : "catching-up");
  }

  useEffect(() => {
    if (voice === DEVICE || !["starting", "playing", "catching-up"].includes(state)) return;
    const tick = setInterval(() => {
      const now = run.current;
      const time = context.current!.currentTime;
      const heard = now.starts.findLast((s) => s.at <= time);
      if (heard) setPart(heard.part);
      if (now.flowing && time >= now.next) {
        if (now.asked >= live.current.parts.length) return setState("off");
        // It ran out, so it gets further ahead before carrying on.
        now.flowing = false;
        now.need = CATCH_UP;
        setState("catching-up");
      } else if (heard && now.flowing) setState("playing");
      if (now.next - time < AHEAD) ask();
    }, 200);
    return () => clearInterval(tick);
  }, [state, voice, ask]);

  // A phone can stop the sound while the page is out of sight.
  useEffect(() => {
    const back = () => {
      const on = !["off", "getting", "paused"].includes(live.current.state);
      if (on && document.visibilityState === "visible") void context.current?.resume();
    };
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, []);

  /** Takes the voices off this device. */
  async function remove() {
    quiet();
    worker.current?.terminate();
    worker.current = null;
    await caches.delete(KEPT);
    setState("off");
    setVoice(null);
    setLoaded(0);
    setPace(null);
    setHere(NOTHING);
  }

  return { state, voice, part, loaded, error, pace, here, play, stop, pause, resume, remove };
}

const fresh = (from: number) => ({
  /** The stretch being made, or to be made next. */
  asked: from,
  busy: false,
  rate: 24_000,
  /** Sound that's waiting for enough of it to start with. */
  held: [] as { audio: Float32Array<ArrayBuffer>; index: number }[],
  flowing: false,
  need: HEAD_START,
  /** When the next sound should start, and when each stretch did, on the sound's own clock. */
  next: 0,
  starts: [] as { part: number; at: number }[],
  sources: new Set<AudioBufferSourceNode>(),
  made: 0,
  took: 0,
});
