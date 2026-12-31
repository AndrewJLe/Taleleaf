"use client";

import { SLEEPS, SPEEDS, type useListening } from "@/lib/use-listening";

/** What controls reading aloud, over the bottom of the page. */
export function ListenBar({ listening, where }: { listening: ReturnType<typeof useListening>; where: string }) {
  const { playing, failed, voices, choices, choose, sleepIn, setSleep, pause, resume, next, previous, stop } = listening;
  const field = "min-h-10 field px-2.5 font-semibold";
  return (
    <section
      aria-label="Listening"
      className="look-around relative z-20 mx-auto mb-2 flex shrink-0 w-[min(720px,calc(100%-1rem))] flex-wrap items-center gap-x-3 gap-y-1.5 rounded-2xl border border-line bg-panel px-3 py-2.5 text-ink shadow-[0_14px_40px_rgb(20_25_20/0.24)] sm:px-4"
    >
      <div className="flex items-center gap-0.5">
        <Control label="Back a sentence" onClick={previous}>
          <path d="M18 5l-9 7 9 7zM6 5v14" />
        </Control>
        <button
          aria-label={playing ? "Pause" : "Play"}
          className="grid size-12 place-items-center rounded-full bg-leaf text-on-leaf hover:bg-leaf-strong"
          onClick={() => (playing ? pause() : resume())}
        >
          <svg width="18" height="20" viewBox="0 0 18 20" fill="currentColor" aria-hidden>
            <path d={playing ? "M2.5 2H7v16H2.5zM11 2h4.5v16H11z" : "M3.5 1.5v17L17.5 10z"} />
          </svg>
        </button>
        <Control label="Forward a sentence" onClick={next}>
          <path d="M6 5l9 7-9 7zM18 5v14" />
        </Control>
      </div>
      <p role="status" className="min-w-0 flex-1 truncate max-sm:basis-24">
        {failed ? "This voice isn’t working. Try another." : where}
      </p>
      <select
        aria-label="Speed"
        className={field}
        value={choices.speed}
        onChange={(e) => choose({ speed: Number(e.target.value) })}
      >
        {SPEEDS.map((s) => (
          <option key={s} value={s}>
            {s}×
          </option>
        ))}
      </select>
      {voices.length > 1 && (
        <select
          aria-label="Voice"
          className={`${field} max-w-40`}
          value={choices.voice}
          onChange={(e) => choose({ voice: e.target.value })}
        >
          <option value="">Usual voice</option>
          {voices.map((v) => (
            <option key={v.voiceURI} value={v.voiceURI}>
              {v.name.replace(/^Microsoft /, "")}
            </option>
          ))}
        </select>
      )}
      <select
        aria-label="Sleep timer"
        className={field}
        value={sleepIn === null ? "off" : "on"}
        onChange={(e) => setSleep(e.target.value === "off" ? null : Number(e.target.value))}
      >
        {sleepIn !== null && <option value="on">{sleepIn} min left</option>}
        <option value="off">{sleepIn === null ? "Sleep timer" : "Turn off timer"}</option>
        {SLEEPS.map((minutes) => (
          <option key={minutes} value={minutes}>
            {minutes} minutes
          </option>
        ))}
      </select>
      <label className="flex min-h-10 items-center gap-2">
        <input
          type="checkbox"
          className="size-5 accent-leaf"
          checked={choices.stop}
          onChange={(e) => choose({ stop: e.target.checked })}
        />
        Stop at chapter end
      </label>
      <button
        aria-label="Stop listening"
        title="Stop listening"
        className="ml-auto grid size-10 place-items-center rounded-lg text-muted hover:bg-shell hover:text-ink"
        onClick={stop}
      >
        <svg width="13" height="13" viewBox="0 0 14 14" aria-hidden>
          <path d="M2 2l10 10M12 2L2 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      </button>
    </section>
  );
}

function Control({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      aria-label={label}
      title={label}
      className="grid size-11 place-items-center rounded-lg hover:bg-shell"
      onClick={onClick}
    >
      <svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
        strokeLinecap="round"
        aria-hidden
      >
        {children}
      </svg>
    </button>
  );
}
