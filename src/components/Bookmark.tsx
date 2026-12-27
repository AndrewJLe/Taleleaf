/** The reading marker's icon. Filled in when the marker is right here. */
export function Bookmark({ filled }: { filled: boolean }) {
  return (
    <svg
      width="11"
      height="15"
      viewBox="0 0 11 15"
      aria-hidden
      className={`shrink-0 ${filled ? "text-leaf" : "text-edge"}`}
    >
      <path
        d="M1 1h9v13l-4.5-3.5L1 14z"
        fill={filled ? "currentColor" : "none"}
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}
