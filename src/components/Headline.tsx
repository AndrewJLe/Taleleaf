"use client";

import { draftOf } from "@/lib/drafts";
import { type GuideEntry, savedName } from "@/lib/guide";
import { LONGEST } from "@/lib/limits";
import { EditLine } from "./EditLine";

/** What's written under someone's name, which the reader can change by clicking it. */
export function Headline({
  bookId,
  entry,
  editing,
  onEdit,
  onSave,
}: {
  bookId: string;
  entry: GuideEntry;
  editing?: boolean;
  /** Takes over what happens when it's clicked. */
  onEdit?: () => void;
  onSave: (text: string) => void;
}) {
  return (
    <EditLine
      value={entry.role ?? ""}
      label={`Headline for ${entry.name}`}
      title={entry.role ? "Change this headline" : "Add a headline"}
      most={LONGEST.headline}
      draft={draftOf.line(bookId, "headline", entry.kind, savedName(entry))}
      changed={!!entry.headline}
      editing={editing}
      onEdit={onEdit}
      onSave={onSave}
      className="text-[17px] text-muted hover:text-ink"
    >
      {entry.role ? (
        <span className="line-clamp-2">{entry.role}</span>
      ) : (
        <span className="on-hover text-base">Add a headline</span>
      )}
    </EditLine>
  );
}

/** Someone's name, which the reader can change for one of their own. */
export function EntryName({
  bookId,
  entry,
  onSave,
}: {
  bookId: string;
  entry: GuideEntry;
  onSave: (name: string) => void;
}) {
  return (
    <EditLine
      value={entry.name}
      label={`What to call ${entry.name}`}
      title={entry.renamed ? `Change this name. The guide says “${savedName(entry)}”` : "Change this name"}
      most={LONGEST.name}
      draft={draftOf.line(bookId, "name", entry.kind, savedName(entry))}
      changed={!!entry.renamed}
      onSave={onSave}
    >
      <span className="min-w-0 wrap-break-word">{entry.name}</span>
    </EditLine>
  );
}
