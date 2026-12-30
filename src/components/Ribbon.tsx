/** A bookmark's ribbon, filled in when the page has one. */
export function Ribbon({ width, on }: { width: number; on: boolean }) {
  return (
    <svg width={width} height={width * 1.45} viewBox="0 0 18 26" aria-hidden className="block">
      <path
        d="M1 0h16v25l-8-6.5L1 25z"
        fill={on ? "currentColor" : "var(--color-page)"}
        stroke="currentColor"
        strokeWidth={on ? 0 : 1.8}
      />
    </svg>
  );
}
