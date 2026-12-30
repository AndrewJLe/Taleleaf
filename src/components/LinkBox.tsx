"use client";

import type { Links, NoteLink } from "@/lib/note-link";

/** What a note without a passage goes with. Either, both or neither can be ticked. */
export function LinkBoxes({
  link,
  value,
  onChange,
}: {
  link: NoteLink;
  value: Links;
  onChange: (links: Links) => void;
}) {
  return (
    <div role="group" aria-label="What this note goes with" className="mt-1.5 flex flex-wrap gap-x-5">
      <LinkBox on={value.page} where={link.where} onChange={(page) => onChange({ ...value, page })} />
      {link.chapterName && (
        <LinkBox
          on={value.chapter}
          where={link.chapterName(value.page)}
          title="It then shows on this chapter’s page in Story world"
          onChange={(chapter) => onChange({ ...value, chapter })}
        />
      )}
    </div>
  );
}

function LinkBox({
  on,
  where,
  title,
  onChange,
}: {
  on: boolean;
  where: string;
  title?: string;
  onChange: (on: boolean) => void;
}) {
  return (
    <label
      className="flex min-h-9 min-w-0 cursor-pointer items-center gap-2 text-[15px] pointer-coarse:min-h-11"
      title={title}
    >
      <input
        type="checkbox"
        className="size-4.5 shrink-0 accent-leaf"
        checked={on}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span className="min-w-0">Link to {where}</span>
    </label>
  );
}
