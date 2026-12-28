export function Logo({ large = false }: { large?: boolean }) {
  return (
    <span
      className={`inline-flex items-center font-semibold tracking-tight ${large ? "gap-2 font-display text-[27px] text-(--lk-brand) sm:gap-[11px] sm:text-[35px]" : "gap-2 font-serif text-xl text-leaf"}`}
    >
      <svg viewBox="4 4 24 24" fill="none" className={large ? "size-[29px] sm:size-[38px]" : "size-[26px]"} aria-hidden>
        <path
          d="M8 24C7 13 14 7 25 7c0 11-6 17-14 15M8 24c2-6 6-9 11-11"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      TaleLeaf
    </span>
  );
}
