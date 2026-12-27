/** Words from the book, shown like a highlight. */
export function Quote({ text }: { text: string }) {
  return (
    <span className="line-clamp-4 font-serif">
      <span className="box-decoration-clone bg-note px-1 py-0.5 text-ink">{text}</span>
    </span>
  );
}
