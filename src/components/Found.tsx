import { pieces } from "@/lib/find-notes";

/** Some words, with what was looked for marked in them. */
export function Found({ text, query }: { text: string; query: string }) {
  return pieces(text, query).map((piece, i) =>
    i % 2 ? (
      <mark key={i} className="rounded-xs bg-note text-leaf-strong">
        {piece}
      </mark>
    ) : (
      piece
    ),
  );
}
