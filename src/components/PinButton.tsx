import { PinIcon } from "./icons";

/** Keeps a note above the others. It's out of sight until the note is pointed at, unless it's on. */
export function PinButton({
  pinned,
  className = "",
  onClick,
}: {
  pinned: boolean;
  className?: string;
  onClick: () => void;
}) {
  return (
    <button
      aria-pressed={pinned}
      aria-label="Pin this note"
      title={pinned ? "Unpin" : "Pin to the top"}
      className={`btn-icon ${pinned ? "text-leaf" : "on-hover"} ${className}`}
      onClick={onClick}
    >
      <PinIcon on={pinned} />
    </button>
  );
}
