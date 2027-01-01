"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { parseEpub } from "@/lib/epub";
import { stretchesToSay } from "@/lib/narration";
import { SAMPLE } from "@/lib/sample";
import { chapterText } from "@/lib/text";
import { DEVICE, DOWNLOAD, useNarrator } from "@/lib/use-narrator";
import { Logo } from "./Logo";

/** The voices that may be used in an app like this one. Cosette and Jean may not, so they're left out. */
const VOICES = ["alba", "azelma", "eponine", "fantine", "javert", "marius"];
const nameOf = (voice: string) => (voice === DEVICE ? "Today’s voice" : voice[0]!.toUpperCase() + voice.slice(1));
const megabytes = (bytes: number) => Math.round(bytes / 1_000_000);

const SAYS = {
  off: "Choose a voice to hear it.",
  getting: "Getting the voices…",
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

  return (
    <div className="min-h-dvh bg-page">
      <main className="mx-auto max-w-2xl px-5 pt-6 pb-48 text-lg leading-relaxed sm:px-8">
        <Link href="/" className="inline-flex min-h-11 items-center">
          <Logo />
        </Link>
        <h1 className="mt-8 font-serif text-4xl font-medium tracking-tight">Hear a narrator</h1>
        <p className="mt-3">
          Natural voices that are made on your own device, reading the sample book. They’re free, and nothing you read is
          sent anywhere.
        </p>

        {here === false && (
          <section className="mt-6 rounded-2xl border border-line bg-panel p-4">
            <p>
              The voices are a {megabytes(DOWNLOAD)} MB download, kept on this device afterwards. Wi-Fi is best.
            </p>
            {state === "getting" || state === "starting" ? (
              <div className="mt-3">
                <progress aria-label="Getting the voices" className="w-full accent-leaf" max={DOWNLOAD} value={loaded} />
                <p role="status">
                  {loaded < DOWNLOAD * 0.99
                    ? `${megabytes(loaded)} of ${megabytes(DOWNLOAD)} MB`
                    : "Almost ready…"}
                </p>
              </div>
            ) : (
              <button className="btn-main mt-3" onClick={() => narrator.get(VOICES[0]!)}>
                Get the voices
              </button>
            )}
          </section>
        )}

        {error && (
          <p role="alert" className="mt-4 rounded-2xl border border-line bg-panel p-4">
            The voice stopped working. Try again, and if it keeps happening, this is why: {error}
          </p>
        )}

        <div role="group" aria-label="Voices" className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {[...VOICES, DEVICE].map((name) => (
            <button
              key={name}
              className="btn-plain aria-pressed:border-leaf aria-pressed:bg-tint aria-pressed:text-leaf"
              aria-pressed={voice === name}
              disabled={parts.length === 0 || state === "getting" || (name !== DEVICE && !here)}
              // A new voice carries on from the same place, so they can be compared.
              onClick={() => narrator.play(name, voice && part < parts.length - 1 ? part : 0)}
            >
              {nameOf(name)}
            </button>
          ))}
        </div>

        {missing && <p className="mt-6">The sample book couldn’t be opened. Check your connection and try again.</p>}
        <article className="mt-8 font-serif whitespace-pre-line">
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
            Voices by{" "}
            <a className="underline" href="https://huggingface.co/kyutai/pocket-tts" target="_blank" rel="noreferrer">
              Kyutai’s Pocket TTS
            </a>
            , shared under{" "}
            <a className="underline" href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">
              CC BY 4.0
            </a>
            , in a smaller version for browsers.
          </p>
          {here && (
            <button className="btn-text" onClick={() => void narrator.remove()}>
              Remove the voices from this device
            </button>
          )}
        </footer>
      </main>

      {reading && voice && (
        <section
          aria-label="Listening"
          className="fixed inset-x-0 bottom-0 z-20 mx-auto mb-[max(0.5rem,env(safe-area-inset-bottom))] flex w-[min(640px,calc(100%-1rem))] items-center gap-3 rounded-2xl border border-line bg-panel px-4 py-3 shadow-[0_14px_40px_rgb(20_25_20/0.24)]"
        >
          <button className="btn-main shrink-0" onClick={state === "paused" ? narrator.resume : narrator.pause}>
            {state === "paused" ? "Play" : "Pause"}
          </button>
          <div className="min-w-0">
            <p role="status" className="font-semibold">
              {nameOf(voice)}: {SAYS[state]}
            </p>
            {voice !== DEVICE && pace !== null && (
              <p className="text-base text-muted">Made at {pace.toFixed(1)}× the speed it’s read</p>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
