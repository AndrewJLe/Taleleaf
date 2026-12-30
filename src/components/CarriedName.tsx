import type { Carried } from "@/lib/use-carry";

/** What's being carried, by the pointer. */
export function CarriedName({ carried, name }: { carried: Carried; name: string }) {
  return (
    <div
      aria-hidden
      className="pointer-events-none fixed z-50 max-w-60 truncate rounded-lg bg-leaf px-3 py-1.5 font-semibold text-on-leaf shadow-lg"
      style={{ left: carried.x + 12, top: carried.y + 10 }}
    >
      {name}
    </div>
  );
}
