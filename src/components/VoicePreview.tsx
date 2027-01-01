"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { parseEpub } from "@/lib/epub";
import { stretchesToSay } from "@/lib/narration";
import { SAMPLE } from "@/lib/sample";
import { chapterText } from "@/lib/text";
import { DEVICE, MODEL_SIZE, useNarrator } from "@/lib/use-narrator";
import { Logo } from "./Logo";

/**
 * A few of the liveliest voices that may be used in an app like this one. Each has a recording of it reading the
 * same paragraph, made with the same model, in public/narrator/samples.
 */
const VOICES = [
  { id: "stuart_bell", name: "Stuart", about: "Man, English. Based on a LibriVox audiobook reader.", size: 5_064_504 },
  { id: "peter_yearsley", name: "Peter", about: "Man, English. Based on a LibriVox audiobook reader.", size: 3_639_088 },
  { id: "bill_boerst", name: "Bill", about: "Man, American. Based on a LibriVox audiobook reader.", size: 6_539_064 },
  { id: "george", name: "George", about: "Man", size: 5_900_088 },
  { id: "michael", name: "Michael", about: "Man", size: 7_128_888 },
  { id: "azelma", name: "Azelma", about: "Woman", size: 7_178_040 },
  { id: "eponine", name: "Eponine", about: "Woman", size: 6_932_280 },
  { id: "fantine", name: "Fantine", about: "Woman", size: 6_440_760 },
];
const nameOf = (id: string) => VOICES.find((v) => v.id === id)?.name ?? "Today’s voice";
const megabytes = (bytes: number) => Math.round(bytes / 1_000_000);

const SAYS = {
  off: "",
  getting: "Downloading",
  starting: "Getting ready to read…",
  playing: "Reading",
  "catching-up": "Waiting for the voice to catch up…",
  paused: "Paused",
};

/** A trial of natural voices that are made on the reader's own device, reading the sample book. */
export function VoicePreview() {
  const [text, setText] = useState("");
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    fetch(SAMPLE.file)
      .then((response) => response.blob())
      .then(parseEpub)
      .then((book) => setText(chapterText(book.chapters[SAMPLE.start.chapter]!)))
      .catch(() => setMissing(true));
  }, []);
  const spans = useMemo(() => stretchesToSay(text), [text]);
  const parts = useMemo(() => spans.map((s) => text.slice(s.start, s.end)), [spans, text]);
  const narrator = useNarrator(parts);
  const { state, voice, part, loaded, error, pace, here } = narrator;
  const reading = state !== "off" && state !== "getting";

  const now = useRef<HTMLElement>(null);
  useEffect(() => {
    if (reading) now.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [part, reading]);

  const player = useRef<HTMLAudioElement>(null);
  const [sample, setSample] = useState<string | null>(null);
  const [silent, setSilent] = useState(false);
  function hear(id: string) {
    const audio = player.current!;
    if (sample === id) return audio.pause();
    narrator.stop();
    setSilent(false);
    setSample(id);
    audio.src = `/narrator/samples/${id}.mp3`;
    audio.play().catch((e: unknown) => {
      // Choosing another sample before this one starts isn't a problem.
      if (e instanceof DOMException && e.name === "AbortError") return;
      setSample(null);
      setSilent(true);
    });
  }
  function read(id: string) {
    player.current?.pause();
    // A new voice carries on from the same place, so they can be compared.
    narrator.play(id, voice && part < parts.length - 1 ? part : 0);
  }

  const sizeOf = (voice: (typeof VOICES)[number]) =>
    (here?.model ? 0 : MODEL_SIZE) + (here?.voices.includes(voice.id) ? 0 : voice.size);
  const chosen = VOICES.find((v) => v.id === voice);
  const total = MODEL_SIZE + (chosen?.size ?? 0);

  return (
    <div className="min-h-dvh bg-page">
      <main className="mx-auto max-w-2xl px-5 pt-6 pb-48 text-lg leading-relaxed sm:px-8">
        <Link href="/" className="inline-flex min-h-11 items-center">
          <Logo />
        </Link>
        <h1 className="mt-8 font-serif text-4xl font-medium tracking-tight">Choose a narrator</h1>
        <p className="mt-3">
          Hear each one read the same paragraph, then download the one you like. They’re free, and your books are read on
          your own device.
        </p>

        {error && (
          <p role="alert" className="mt-4 rounded-2xl border border-line bg-panel p-4">
            The voice stopped working. Try again, and if it keeps happening, this is why: {error}
          </p>
        )}
        {silent && (
          <p role="alert" className="mt-4 rounded-2xl border border-line bg-panel p-4">
            That sample couldn’t be played. Check your connection and try again.
          </p>
        )}

        <audio ref={player} preload="none" onPause={() => setSample(null)} onEnded={() => setSample(null)} />
        <ul aria-label="Narrators" className="mt-6 space-y-2">
          {VOICES.map((v) => (
            <li
              key={v.id}
              className={`rounded-2xl border bg-panel p-4 ${voice === v.id && state !== "off" ? "border-leaf" : "border-line"}`}
            >
              <h2 className="font-semibold">{v.name}</h2>
              <p className="text-base text-muted">{v.about}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <button className="btn-plain" aria-label={`${sample === v.id ? "Stop" : "Hear"} ${v.name}’s sample`} onClick={() => hear(v.id)}>
                  {sample === v.id ? "Stop" : "Hear a sample"}
                </button>
                <button
                  className="btn-plain text-leaf"
                  aria-label={`Read with ${v.name}`}
                  disabled={parts.length === 0 || !here || (state === "getting" && voice === v.id)}
                  onClick={() => read(v.id)}
                >
                  {here && sizeOf(v) > 0 ? `Download · ${megabytes(sizeOf(v))} MB` : "Read to me"}
                </button>
              </div>
            </li>
          ))}
          <li className="rounded-2xl border border-line bg-panel p-4">
            <h2 className="font-semibold">Today’s voice</h2>
            <p className="text-base text-muted">The one your device comes with, to compare.</p>
            <button
              className="btn-plain mt-2 text-leaf"
              aria-label="Read with today’s voice"
              disabled={parts.length === 0}
              onClick={() => read(DEVICE)}
            >
              Read to me
            </button>
          </li>
        </ul>

        {missing && <p className="mt-6">The sample book couldn’t be opened. Check your connection and try again.</p>}
        <article className="mt-10 font-serif whitespace-pre-line">
          {spans.map((span, i) => (
            <span key={span.start}>
              {text.slice(spans[i - 1]?.end ?? 0, span.start).replace(/\n/g, "\n\n")}
              {reading && i === part ? (
                <mark ref={now} className="rounded bg-note text-ink">
                  {parts[i]}
                </mark>
              ) : (
                parts[i]
              )}
            </span>
          ))}
        </article>

        <footer className="mt-12 space-y-3 border-t border-line pt-5 text-base text-muted">
          <p>
            Made with{" "}
            <a className="underline" href="https://huggingface.co/kyutai/pocket-tts" target="_blank" rel="noreferrer">
              Kyutai’s Pocket TTS
            </a>
            , shared under{" "}
            <a className="underline" href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">
              CC BY 4.0
            </a>
            , in a smaller version for browsers. Stuart, Peter and Bill are modeled on Stuart Bell, Peter Yearsley and Bill
            Boerst, from the public domain recordings in{" "}
            <a className="underline" href="https://github.com/OwenTyme/voice-zero" target="_blank" rel="noreferrer">
              Voice-Zero
            </a>
            . The others come from the{" "}
            <a className="underline" href="https://datashare.ed.ac.uk/handle/10283/3443" target="_blank" rel="noreferrer">
              VCTK
            </a>{" "}
            recordings, CC BY 4.0. None of them made these readings themselves.
          </p>
          {here && (here.model || here.voices.length > 0) && (
            <button className="btn-text" onClick={() => void narrator.remove()}>
              Remove the voices from this device
            </button>
          )}
        </footer>
      </main>

      {state !== "off" && voice && (
        <section
          aria-label="Listening"
          className="fixed inset-x-0 bottom-0 z-20 mx-auto mb-[max(0.5rem,env(safe-area-inset-bottom))] flex w-[min(640px,calc(100%-1rem))] items-center gap-3 rounded-2xl border border-line bg-panel px-4 py-3 shadow-[0_14px_40px_rgb(20_25_20/0.24)]"
        >
          {reading && (
            <button className="btn-main shrink-0" onClick={state === "paused" ? narrator.resume : narrator.pause}>
              {state === "paused" ? "Play" : "Pause"}
            </button>
          )}
          <div className="min-w-0 flex-1">
            <p role="status" className="font-semibold">
              {nameOf(voice)}: {SAYS[state]}
            </p>
            {state === "getting" ? (
              <>
                <progress aria-label="Download" className="w-full accent-leaf" max={total} value={loaded} />
                <p className="text-base text-muted">
                  {loaded < total ? `${megabytes(loaded)} of ${megabytes(total)} MB` : "Almost ready…"}
                </p>
              </>
            ) : (
              voice !== DEVICE &&
              pace !== null && <p className="text-base text-muted">Made at {pace.toFixed(1)}× the speed it’s read</p>
            )}
          </div>
          <button className="btn-quiet shrink-0" onClick={narrator.stop}>
            {state === "getting" ? "Cancel" : "Stop"}
          </button>
        </section>
      )}
    </div>
  );
}
