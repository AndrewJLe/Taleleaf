import type { ReactNode } from "react";

/** Small drawings for buttons. They're all drawn in a square of 24, in the colour of the words around them. */

function Icon({
  size = 18,
  fill = "none",
  width = 1.9,
  children,
}: {
  size?: number;
  fill?: string;
  width?: number;
  children: ReactNode;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={fill}
      stroke="currentColor"
      strokeWidth={width}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="shrink-0"
      aria-hidden
    >
      {children}
    </svg>
  );
}

export const PencilIcon = ({ size = 16 }: { size?: number }) => (
  <Icon size={size}>
    <path d="M4.5 19.5l1-4.5L16 4.5 19.5 8 9 18.5z" />
  </Icon>
);
export const CrossIcon = ({ size = 16 }: { size?: number }) => (
  <Icon size={size} width={2.1}>
    <path d="M6 6l12 12M18 6L6 18" />
  </Icon>
);
export const BinIcon = () => (
  <Icon size={17}>
    <path d="M5 7h14M10 7V4.500h4V7M7 7l.8 12.500h8.400L17 7M10.5 11v5M13.5 11v5" />
  </Icon>
);
export const PlusIcon = () => (
  <Icon width={2.2}>
    <path d="M12 5v14M5 12h14" />
  </Icon>
);
export const NextIcon = () => (
  <Icon size={20} width={2}>
    <path d="M9 5l7 7-7 7" />
  </Icon>
);
export const PreviousIcon = () => (
  <Icon size={20} width={2.2}>
    <path d="M15 5l-7 7 7 7" />
  </Icon>
);
export const TickIcon = ({ size = 15 }: { size?: number }) => (
  <Icon size={size} width={3}>
    <path d="M5 12.500l4.5 4.500L19 7.5" />
  </Icon>
);
export const FolderIcon = () => (
  <Icon size={20} width={1.7}>
    <path d="M3.5 7.500a2 2 0 0 1 2-2h4l2 2.500h7a2 2 0 0 1 2 2v7.500a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z" />
  </Icon>
);
export const BooksIcon = () => (
  <Icon size={20} width={1.7}>
    <path d="M4 4.500h4v15H4zM8 4.500h4v15H8zM13 6l3.5-1L20 18.500l-3.5 1z" />
  </Icon>
);
export const HeartIcon = ({ on }: { on?: boolean }) => (
  <Icon size={21} fill={on ? "currentColor" : "none"}>
    <path d="M12 19.500S4.5 15 4.5 9.700A3.9 3.9 0 0 1 12 8.200a3.9 3.9 0 0 1 7.5 1.500C19.5 15 12 19.5 12 19.500z" />
  </Icon>
);
export const PinIcon = ({ on }: { on?: boolean }) => (
  <Icon size={19} fill={on ? "currentColor" : "none"} width={1.7}>
    <path d="M9 4h6l-1 6 3.5 3.500h-11L10 10zM12 13.500V20" />
  </Icon>
);
export const DotsIcon = () => (
  <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor" aria-hidden>
    {[4, 10, 16].map((x) => (
      <circle key={x} cx={x} cy="10" r="1.7" />
    ))}
  </svg>
);
export const GripIcon = () => (
  <svg width="11" height="17" viewBox="0 0 12 18" fill="currentColor" aria-hidden>
    {[3, 9, 15].flatMap((y) => [3, 9].map((x) => <circle key={`${x}-${y}`} cx={x} cy={y} r="1.6" />))}
  </svg>
);
/** The reading marker: a ribbon with a leaf on it, or only the ribbon when it's small. */
export const MarkerIcon = ({ width }: { width: number }) => (
  <svg width={width} height={width * 1.55} viewBox="0 0 22 34" className="shrink-0" aria-hidden>
    <path d="M1 0h20v33l-10-7.500L1 33z" fill="currentColor" />
    {width > 16 && (
      <path
        d="M6 17c0-6 4-9 10-9 0 7-3 10.5-8 10.500M6 20c1-4 3.5-6.5 6.5-8"
        fill="none"
        stroke="var(--color-page)"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    )}
  </svg>
);

export const PageIcon = () => (
  <svg width="12" height="15" viewBox="0 0 12 15" fill="none" aria-hidden>
    <path d="M1.2 1.2h6l3.6 3.6v9H1.2zM7 1.4V5h3.6" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
  </svg>
);

/** Sliders, for changing how something looks. */
export const SlidersIcon = () => (
  <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden>
    <path
      d="M2 5.500h6M13 5.500h3M2 12.500h3M10 12.500h6M10.500 3v5M7.500 10v5"
      stroke="currentColor"
      strokeWidth="1.700"
      strokeLinecap="round"
    />
  </svg>
);

/** An arrow leaving a box. */
export const ExportIcon = () => (
  <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden>
    <path
      d="M9 11V2M5.500 5L9 1.800 12.500 5M3 9.500V16h12V9.500"
      stroke="currentColor"
      strokeWidth="1.700"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const NotebookIcon = () => (
  <svg
    width="21"
    height="21"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden
  >
    <path d="M6 3.500h12.500v17H6zM3.500 8H8M3.500 12H8M3.500 16H8M11.500 8h4M11.500 11.500h4" />
  </svg>
);

export const PeopleIcon = () => (
  <svg
    width="21"
    height="21"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    aria-hidden
  >
    <circle cx="9" cy="8.500" r="3.300" />
    <path d="M3.500 19c0-3.300 2.400-5.300 5.500-5.300s5.500 2 5.500 5.300M15.500 5.600a3.200 3.200 0 0 1 0 5.800M17 14.200c2.200.6 3.500 2.300 3.500 4.800" />
  </svg>
);

export const LensIcon = () => (
  <svg width="19" height="19" viewBox="0 0 24 24" fill="none" aria-hidden>
    <path
      d="M16.5 10.5a6 6 0 1 1-12 0 6 6 0 0 1 12 0zM15 15l5 5"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
    />
  </svg>
);

/** An envelope, for a guess that's sealed. */
export const SealIcon = () => (
  <Icon size={17} width={1.8}>
    <path d="M4 6h16v12H4zM4.500 6.500L12 13l7.500-6.500" />
  </Icon>
);

/** A speech bubble, for something the reader wrote. */
export const NoteIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
    <path d="M4 5.5h16v11h-8.5L7 20v-3.5H4z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
  </svg>
);
