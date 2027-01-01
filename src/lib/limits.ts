/**
 * The most characters that anything a reader writes can have.
 *
 * What syncs can take up to 200,000 bytes in the account, and a character can take three. So a note at its longest
 * still leaves plenty of room for the passages it's about.
 */
export const LONGEST = {
  note: 10_000,
  question: 2000,
  /** What the reader thinks will happen. */
  guess: 500,
  /** A book's title, and its author. */
  title: 200,
  /** The line under a character's or place's name. */
  headline: 120,
  /** What the reader calls a character or place. */
  name: 60,
  folder: 60,
  /** The reader's own name. */
  profile: 60,
  theme: 40,
  tag: 30,
} as const;

/**
 * How many characters a note has to lose before it can be saved. One that was already longer than the limit can be
 * saved at the length it has, so that nothing has to be cut just to change its tags.
 */
export const overBy = (text: string, ...saved: string[]): number =>
  Math.max(0, text.length - Math.max(LONGEST.note, ...saved.map((s) => s.length)));
