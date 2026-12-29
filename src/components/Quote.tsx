import { type Color, PLAIN } from "@/lib/colors";

/** Words from the book, shown like a highlight. */
export function Quote({ text, color = PLAIN }: { text: string; color?: Color }) {
  return (
    <span className="line-clamp-4 pb-1 font-serif">
      <span data-color={color} className="marked box-decoration-clone py-0.5">
        {text}
      </span>
    </span>
  );
}
