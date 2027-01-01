import { sentencesFrom } from "./sentences";

/** About how many characters the narrator can say in one breath without the words being cut up. */
const BREATH = 200;

/**
 * A chapter in the stretches a narrator says at a time. Short sentences in the same paragraph go together, as
 * they sound better said in one go.
 */
export function stretchesToSay(text: string): { start: number; end: number }[] {
  const all: { start: number; end: number }[] = [];
  for (const sentence of sentencesFrom(text, 0)) {
    const last = all.at(-1);
    if (last && sentence.end - last.start <= BREATH && !text.slice(last.end, sentence.start).includes("\n")) {
      last.end = sentence.end;
    } else all.push({ ...sentence });
  }
  return all;
}

const TITLES: Record<string, string> = { Mr: "Mister", Mrs: "Missus", Dr: "Doctor", Prof: "Professor" };

/** The same words, written so that the narrator can say them. It only knows plain punctuation. */
export const sayable = (text: string) =>
  text
    .replace(/[\u2060\u00ad\u200b\ufeff]/g, "")
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/\b(Mr|Mrs|Dr|Prof)\./g, (_, title: string) => TITLES[title]!)
    .replace(/\s*[—–]+\s*(?=["'])/g, "...")
    .replace(/(?<=\d)–(?=\d)/g, " to ")
    .replace(/\s*[—–]+\s*/g, ", ")
    .replace(/…/g, "...")
    .replace(/\s+/g, " ")
    .trim();
