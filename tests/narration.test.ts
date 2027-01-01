import { expect, test } from "vitest";
import { sayable, stretchesToSay } from "@/lib/narration";

const said = (text: string) => stretchesToSay(text).map((s) => text.slice(s.start, s.end));

test("short sentences are said together, but never across paragraphs", () => {
  expect(said("Yes. He came.\nThen he left.")).toEqual(["Yes. He came.", "Then he left."]);
  const long = `${"word ".repeat(30)}end.`;
  expect(said(`${long} ${long}`)).toEqual([long, long]);
});

test("marks with nothing to say are left out", () => {
  expect(said("One.\n* * *\nTwo.")).toEqual(["One.", "Two."]);
});

test("words are written the way the narrator can say them", () => {
  expect(sayable("“Well, Mr. Holmes—what’s that?”")).toBe('"Well, Mister Holmes, what\'s that?"');
  expect(sayable("“I never—”")).toBe('"I never..."');
  expect(sayable("Dr. Mortimer, 1882–1884")).toBe("Doctor Mortimer, 1882 to 1884");
});
