import { describe, expect, it } from "vitest";
import { chapterNames, writeNumber } from "@/lib/chapter-names";

const names = (titles: string[], reached: number, as: "roman" | "digits" | "words" = "roman") =>
  chapterNames(titles, "The Book", reached, as);

it("writes numbers three ways", () => {
  expect([4, 9, 14, 40, 99, 121].map((n) => writeNumber(n, "roman"))).toEqual([
    "IV",
    "IX",
    "XIV",
    "XL",
    "XCIX",
    "CXXI",
  ]);
  expect([4, 21, 100, 121].map((n) => writeNumber(n, "words"))).toEqual([
    "Four",
    "Twenty-one",
    "One hundred",
    "One hundred and twenty-one",
  ]);
  expect(writeNumber(12, "digits")).toBe("12");
});

describe("chapters not reached yet", () => {
  it("show only their number", () => {
    const titles = ["Dedication", "I: Mr. Sherlock Holmes", "II: The Curse", "XIV: The Hound"];
    expect(names(titles, 1)).toEqual(["Dedication", "Chapter I: Mr. Sherlock Holmes", "Chapter II", "Chapter XIV"]);
    expect(names(titles, 1, "digits").slice(1)).toEqual(["Chapter 1: Mr. Sherlock Holmes", "Chapter 2", "Chapter 14"]);
    expect(names(titles, 1, "words").slice(2)).toEqual(["Chapter Two", "Chapter Fourteen"]);
  });

  it("never give a name away, however it's written", () => {
    const titles = [
      "Start",
      "Chapter Two: Killer",
      "CHAPTER THREE Killer",
      "4. Killer",
      "5 Killer",
      "Chapter Twenty-One – Killer",
      "Chapter 22 Killer",
      "Part Two: Killer",
      "Prologue: Killer",
      "Epilogue – Killer",
      "Killer",
      "I Am Killer",
      "Mix Killer",
      "Book of Killer",
      "Chapter of the Killer",
      "1066 Killer",
    ];
    const shown = names(titles, 0);
    expect(shown.filter((n) => /killer|mix|1066/i.test(n))).toEqual([]);
    expect(shown.slice(1, 11)).toEqual([
      "Chapter II",
      "Chapter III",
      "Chapter IV",
      "Chapter V",
      "Chapter XXI",
      "Chapter XXII",
      "Part II",
      "Prologue",
      "Epilogue",
      "Name hidden",
    ]);
  });

  it("are counted when a book only names them", () => {
    expect(names(["Preface", "Arrival", "The Fall", "Home"], 1)).toEqual([
      "Preface",
      "Arrival",
      "Chapter II",
      "Chapter III",
    ]);
  });
});

it("leaves names that only look numbered alone", () => {
  expect(names(["I Am Born", "Civil Wars", "The Book", "", "Seven Days"], 9)).toEqual([
    "I Am Born",
    "Civil Wars",
    "The Book",
    "Section 4",
    "Seven Days",
  ]);
});
