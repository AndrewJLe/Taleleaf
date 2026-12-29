"use client";

import { Pointer, Prop, Stage, Typed } from "./parts";
import { useScenes } from "./use-scenes";

const [REACH, PRESS, LOOK, SUGGEST, REACH2, PRESS2, MERGE, DONE, FADE] = [1, 2, 3, 4, 5, 6, 7, 8, 9];
const TIMES = [1300, 900, 260, 1500, 1700, 900, 260, 750, 4600, 450];

const quote = (words: string) => (
  <span className="block font-serif">
    <span className="bg-note box-decoration-clone px-1 py-0.5">{words}</span>
  </span>
);
const FRIENDS = "his friends of the C.C.H.";
const WORDS = "the words ‘Charing Cross’";
const COMBINED = "C.C.H. is Charing Cross Hospital.";

/** Two notes about the same thing are found, and become one when asked. */
export function TidyDemo() {
  const { stage, step, playing, setPlaying, running } = useScenes(TIMES, DONE!);
  const paired = step >= SUGGEST! && step < MERGE!;
  const merged = step >= MERGE!;
  const note =
    "rounded-lg border bg-panel px-4 py-3 transition-[border-color,box-shadow,transform,opacity] duration-600";
  const pair = paired ? "border-leaf shadow-[0_0_0_2px_var(--color-leaf)]" : "border-line";
  /** What the two have in common stands out once it's been spotted. */
  const shared = (
    <span className={`transition-colors duration-500 ${paired ? "font-semibold text-leaf" : ""}`}>C.C.H.</span>
  );
  return (
    <Stage
      stage={stage}
      running={running}
      playing={playing}
      onPlaying={setPlaying}
      fading={step === FADE}
      story="Someone has three notes. TaleLeaf finds that two are about the same initials on a walking stick, C.C.H., and suggests combining them. They agree, and the two become one note with both highlights."
    >
      <div className="flex h-full flex-col bg-shell px-5 py-6 sm:px-8">
        <p className="font-semibold text-leaf">Your notes</p>
        <div className="relative mt-3 space-y-3">
          <div className="relative space-y-3">
            <div className={`${note} ${pair} ${merged ? "opacity-0" : ""}`}>
              {quote(FRIENDS)}
              <p className="mt-1.5">What does {shared} stand for?</p>
            </div>
            <div className={`${note} ${pair} ${merged ? "-translate-y-[calc(100%+12px)] opacity-0" : ""}`}>
              {quote(WORDS)}
              <p className="mt-1.5">{shared} is a hospital!</p>
            </div>
            <div
              className={`absolute inset-x-0 top-0 rounded-lg border border-line bg-panel px-4 py-3 transition-opacity duration-500 ${merged ? "delay-300" : "opacity-0"}`}
            >
              {quote(FRIENDS)}
              <span className="mt-1.5 block">{quote(WORDS)}</span>
              <p className="mt-1.5">
                <Typed text={COMBINED} on={merged} done={false} ai after={500} />
              </p>
            </div>
          </div>
          {/* Moves up into the space the two of them left. */}
          <div className={`${note} border-line ${merged ? "-translate-y-[58px] delay-200" : ""}`}>
            {quote("a step upon the stair")}
            <p className="mt-1.5">Who’s at the door?</p>
          </div>
        </div>

        <p className="mt-5 border-t border-line pt-4 font-semibold">Tidy up your notes</p>
        <div className="mt-2.5 grid min-h-10 items-start max-sm:min-h-[4.5rem] *:[grid-area:1/1]">
          <div
            className={`flex flex-wrap items-center gap-x-4 gap-y-2 transition-opacity duration-300 ${step <= LOOK! ? "" : "opacity-0"}`}
          >
            <Prop point="find" pressed={step === PRESS}>
              {step === LOOK ? "Finding suggestions…" : "Find suggestions"}
            </Prop>
          </div>
          <div
            className="demo-rise flex flex-wrap items-center gap-x-4 gap-y-2"
            data-on={(step >= SUGGEST! && step <= PRESS2!) || undefined}
          >
            <Prop point="combine" pressed={step === PRESS2}>
              Combine
            </Prop>
            <span>These are both about C.C.H.</span>
          </div>
          <p className="demo-rise flex min-h-10 items-center" data-on={step >= DONE! || undefined}>
            One note, with both highlights kept.
          </p>
        </div>
      </div>
      <Pointer
        stage={stage}
        at={step === REACH || step === PRESS ? "find" : step === REACH2 || step === PRESS2 ? "combine" : null}
        pressing={step === PRESS || step === PRESS2}
      />
    </Stage>
  );
}
