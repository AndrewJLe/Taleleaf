"use client";

import { useLayoutEffect, useState } from "react";
import { COLORS } from "@/lib/colors";
import { Pointer, Sheets, Stage, Typed, typingTime } from "./parts";
import { useScenes } from "./use-scenes";

const HUNCH = "Who’s at the door?";
const LINE = "a step upon the stair";

const [REACH, SELECT, MENU, CHOOSE, WRITE, , PAGE2, PAGE3, GOTO, CLICK, BACK, FADE] = [
  1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12,
];
const TIMES = [700, 800, 1000, 900, 260, typingTime(HUNCH) + 500, 900, 1500, 1500, 1000, 260, 4200, 450];

/** A line is highlighted and gets a note, reading goes on, and the note leads back to the line. */
export function NotesDemo() {
  const { stage, step, playing, setPlaying, running } = useScenes(TIMES, BACK!);
  const at = step === PAGE2 ? 1 : step >= PAGE3! && step <= CLICK! ? 2 : 0;
  const [menu, setMenu] = useState({ left: 0, top: 0 });
  // Beside the words, as in the reader.
  useLayoutEffect(() => {
    if (step !== REACH) return;
    const line = [...stage.current!.querySelector("mark")!.getClientRects()].at(-1)!;
    const base = stage.current!.getBoundingClientRect();
    setMenu({ left: Math.max(16, line.left + line.width / 2 - base.left - 122), top: line.bottom - base.top + 10 });
  }, [stage, step]);
  const noted = step >= WRITE!;
  const pointing =
    step === REACH
      ? "start"
      : step === SELECT
        ? "end"
        : step === MENU || step === CHOOSE
          ? "add"
          : step === GOTO || step === CLICK
            ? "note"
            : null;

  const pages = [
    {
      chapter: "Chapter I",
      text: (
        <p>
          “Now is the dramatic moment of fate, Watson, when you hear <span data-point="start" />
          <mark className="demo-mark" data-on={step >= SELECT! || undefined} data-found={step === BACK || undefined}>
            {LINE}
          </mark>
          <span data-point="end" /> which is walking into your life, and you know not whether for good or ill.”
        </p>
      ),
    },
    {
      chapter: "Chapter I",
      text: (
        <p>
          The appearance of our visitor was a surprise to me, since I had expected a typical country practitioner. He
          was a very tall, thin man, with a long nose like a beak…
        </p>
      ),
    },
    {
      chapter: "Chapter II",
      text: (
        <>
          <p>“I have in my pocket a manuscript,” said Dr. James Mortimer.</p>
          <p className="mt-3">“I observed it as you entered the room,” said Holmes.</p>
        </>
      ),
    },
  ];

  return (
    <Stage
      stage={stage}
      running={running}
      playing={playing}
      onPlaying={setPlaying}
      fading={step === FADE}
      story={`Someone highlights “${LINE}” in Chapter I and adds a note: ${HUNCH} They read on to Chapter II, then choose the note, which takes them back to the highlighted line.`}
    >
      <div className="grid h-full sm:grid-cols-[1.45fr_1fr]">
        <div className="relative grid overflow-hidden">
          <Sheets
            at={at}
            pages={pages.map((page, i) => (
              <div key={i} className="min-h-[19rem] px-5 pt-6 sm:min-h-[20.5rem] sm:px-8">
                <p className="text-sm text-muted">{page.chapter}</p>
                <div className="mt-9 font-serif text-lg leading-[1.7]">{page.text}</div>
              </div>
            ))}
          />
          {/* The same menu as in the reader. */}
          <div
            className="demo-rise absolute z-10 flex w-61 items-center rounded-[14px] border border-edge bg-panel px-2.5 py-1.5 text-[15px] font-semibold shadow-lg"
            data-on={step === MENU || step === CHOOSE || undefined}
            style={menu}
          >
            {COLORS.map((color) => (
              <span key={color} data-color={color} className="mark-dot mr-2 size-[22px] rounded-full border-2" />
            ))}
            <span className="mr-1 h-5 w-px bg-line" />
            <span
              data-point="add"
              className={`flex-1 rounded-lg py-1.5 text-center ${step === CHOOSE ? "bg-shell" : ""}`}
            >
              Note
            </span>
          </div>
        </div>
        <div className="min-h-44 border-line bg-shell px-5 py-6 max-sm:border-t sm:border-l sm:px-6">
          <p className="font-semibold text-leaf">Your notes</p>
          <div
            data-point="note"
            data-on={noted || undefined}
            className={`demo-rise mt-3 rounded-lg border bg-panel p-3.5 ${step === CLICK || step === BACK ? "border-leaf" : "border-line"}`}
          >
            <p className="font-serif">
              <span data-color="green" className="marked box-decoration-clone py-0.5">
                {LINE}
              </span>
            </p>
            <p className="mt-1.5">
              <Typed text={HUNCH} on={step === WRITE} done={step > WRITE!} />
            </p>
            <p className="mt-1 text-sm text-muted">Chapter I</p>
          </div>
        </div>
      </div>
      <Pointer stage={stage} at={pointing} pressing={step === SELECT || step === CHOOSE || step === CLICK} />
    </Stage>
  );
}
