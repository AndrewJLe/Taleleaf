"use client";

import { useConnection } from "@/lib/ai/connection";
import type { GuideState } from "@/lib/use-guide";
import { openAiSettings } from "./AiSettings";

interface Props {
  state: GuideState;
  chapterTitle: (chapter: number) => string;
  /** One line across the page, rather than a box in the panel. */
  wide?: boolean;
}

/** Whether there's anything for a GuideOffer to say. */
export const isBehind = ({ on, readyMade, ended, catchingUp, error, parts }: GuideState) =>
  (on === true || readyMade) && parts.length > 0 && ended && !catchingUp && !error;

/** Asks before the guide reads any further, since that's paid for with the reader's own key. */
export function GuideOffer({ state, chapterTitle, wide }: Props) {
  const ai = useConnection();
  if (!isBehind(state)) return null;
  const { readyMade, updating, parts, offer } = state;
  const end = parts.at(-1)!.chapter;
  return (
    <div
      role="status"
      className={
        wide
          ? "flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-line bg-notice px-4 py-2 md:justify-center md:px-6"
          : "mb-5 rounded-lg bg-notice px-4 py-3"
      }
    >
      <p>
        {updating
          ? "Guides now also show who people are, how they’re connected and where they were last seen. "
          : `${readyMade ? "This ready-made guide" : "Your guide"} stops ${end === offer.chapter ? "partway through" : "in"} ${chapterTitle(end)}. `}
        {ai
          ? `${ai.name} can ${updating ? "make yours again" : "follow along"} ${offer.whole ? `to the end of ${end === offer.chapter && !updating ? "it" : chapterTitle(offer.chapter)}` : "to a few pages past yours"}.${updating ? " The one you have stays until it’s ready." : ""}`
          : "To carry on, connect an AI of your own."}
      </p>
      <button
        className={`min-h-11 font-semibold text-leaf hover:underline ${wide ? "" : "mt-1"}`}
        onClick={() => (ai ? void state.readOn() : openAiSettings())}
      >
        {ai ? `${updating ? "Make it again" : "Update"} for ${dollars(offer.cost)}` : "Connect an AI"}
      </button>
    </div>
  );
}

export function dollars(amount: number): string {
  if (amount === 0) return "nothing";
  return amount < 0.01 ? "less than 1¢" : amount < 1 ? `about ${Math.round(amount * 100)}¢` : `$${amount.toFixed(2)}`;
}
