// Suites: words
// My Words: each spelling once, and searching.
import { describe, expect, it } from "vitest";
import { duplicateOf, guideDayWords, matchesSearch } from "../wordBank";
import onceCases from "./wordsOnce.cases.json";

describe("each spelling once (shared cases)", () => {
  const mineRow = (h: string) => ({ id: `mine:${h}`, hangul: h, romanization: "", meanings: ["m"], pos: "noun" as const, examples: [], tenses: null });
  it.each(onceCases.duplicate)("duplicate of $hangul", (c) => {
    expect(duplicateOf(c.hangul, c.mine.map((h) => ({ hangul: h })))).toBe(c.expect);
  });
  it.each(onceCases.dayWords)("day words $spellings", (c) => {
    expect(guideDayWords(c.spellings, c.mine.map(mineRow)).map((w) => w.id)).toEqual(c.expect);
  });
});

describe("My Words search (shared cases)", () => {
  it.each(onceCases.search)("query '$query'", (c) => {
    expect(matchesSearch(onceCases.searchWord, c.query)).toBe(c.expect);
  });
});
