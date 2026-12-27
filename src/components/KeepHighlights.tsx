import { useId } from "react";
import type { Keep } from "@/lib/tidy";
import type { Source } from "@/lib/types";

/** Asks what should happen to the highlights when notes become one. */
export function KeepHighlights({
  passages,
  value,
  onChange,
}: {
  passages: Source[];
  value: Keep;
  onChange: (keep: Keep) => void;
}) {
  const name = useId();
  const options: { keep: Keep; label: string; quote?: string }[] = [
    { keep: "all", label: passages.length === 2 ? "Keep both highlights" : `Keep all ${passages.length} highlights` },
    ...passages.map((p, i) => ({ keep: i, label: "Keep only", quote: p.quote })),
  ];
  return (
    <fieldset>
      <legend className="mb-1 font-semibold">Which highlights should the note keep?</legend>
      {options.map(({ keep, label, quote }) => (
        <label key={keep} className="flex min-h-11 cursor-pointer items-start gap-2.5 py-2">
          <input
            type="radio"
            name={name}
            className="mt-1 size-4 shrink-0 accent-leaf"
            checked={value === keep}
            onChange={() => onChange(keep)}
          />
          <span className="min-w-0">
            {label}
            {quote && <span className="line-clamp-2 font-serif text-muted">“{quote}”</span>}
          </span>
        </label>
      ))}
    </fieldset>
  );
}
