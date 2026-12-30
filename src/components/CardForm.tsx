"use client";

import { useEffect, useRef } from "react";
import { discardDraft, draftOf, useDraft } from "@/lib/drafts";
import { type GuideEntry, savedName } from "@/lib/guide";
import { type Card, cardOf, LONGEST_HEADLINE, LONGEST_NAME, usualCard } from "@/lib/headlines";
import { Leaf } from "./Leaf";
import { LeafFields } from "./LeafFields";

const same = (a: Card, b: Card) => JSON.stringify(a) === JSON.stringify(b);

/** Changing how someone or somewhere is shown: name, headline and leaf, all saved together. */
export function CardForm({
  bookId,
  entry,
  onSave,
  onClose,
  onUnsaved,
}: {
  bookId: string;
  entry: GuideEntry;
  onSave: (card: Card) => void;
  onClose: () => void;
  onUnsaved?: (unsaved: boolean) => void;
}) {
  const key = draftOf.line(bookId, "card", entry.kind, savedName(entry));
  const saved = cardOf(entry);
  const draft = useDraft(key, JSON.stringify(saved));
  const card = JSON.parse(draft.text) as Card;
  const set = (changes: Partial<Card>) => draft.write(JSON.stringify({ ...card, ...changes }));
  const usual = usualCard(entry);

  const box = useRef<HTMLInputElement>(null);
  useEffect(() => box.current?.focus({ preventScroll: true }), []);
  const tell = useRef(onUnsaved);
  useEffect(() => {
    tell.current = onUnsaved;
  });
  useEffect(() => tell.current?.(draft.unsaved), [draft.unsaved]);

  const field =
    "mt-1 block min-h-10.5 w-full rounded-lg border border-edge bg-page px-3 font-normal placeholder:text-muted placeholder:opacity-100";
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        draft.done();
        onSave(card);
        onClose();
      }}
    >
      <div className="flex items-start gap-3.5">
        <span className="mt-6">
          <Leaf entry={{ ...entry, name: card.name || entry.name, leaf: card.leaf }} size="medium" />
        </span>
        <div className="min-w-0 flex-1 space-y-2.5">
          <label className="block text-[15px] font-semibold">
            Name
            <input
              ref={box}
              value={card.name}
              maxLength={LONGEST_NAME}
              placeholder={usual.name}
              onChange={(e) => set({ name: e.target.value })}
              className={field}
            />
          </label>
          <label className="block text-[15px] font-semibold">
            Headline
            <input
              value={card.headline}
              maxLength={LONGEST_HEADLINE}
              placeholder={usual.headline || "Who they are, in a few words"}
              onChange={(e) => set({ headline: e.target.value })}
              className={field}
            />
          </label>
        </div>
      </div>
      <div className="mt-4 border-t border-line pt-3.5">
        <LeafFields
          entry={{ ...entry, name: card.name || entry.name }}
          look={card.leaf}
          onChange={(leaf) => set({ leaf })}
        />
      </div>
      <div className="mt-4 flex items-center gap-2">
        <button className="btn-main min-h-10.5 px-5">Save</button>
        <button
          type="button"
          className="btn-plain min-h-10.5 px-4"
          onClick={() => {
            discardDraft(key, "Your changes were discarded");
            onClose();
          }}
        >
          Cancel
        </button>
        {!same(card, usual) && (
          <button
            type="button"
            title="Go back to the guide’s name, headline and leaf"
            className="min-h-10 px-2 text-sm text-muted hover:text-ink hover:underline"
            onClick={() => draft.write(JSON.stringify(usual))}
          >
            Reset
          </button>
        )}
      </div>
    </form>
  );
}
