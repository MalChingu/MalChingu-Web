// Suites: translate
// Korean typed in English letters.
import { describe, expect, it } from "vitest";
import { deromanize, koreanLexicon } from "../deromanize";
import type { Word } from "../models";
import { readRomanized, soundsOut, spellsKorean } from "../romanized";
import builtInWords from "../words.json";
import deromanizeCases from "./deromanize.cases.json";
import romanizedCases from "./romanized.cases.json";

describe("romanized Korean (shared cases)", () => {
  const words = romanizedCases.words as unknown as Word[];
  it.each(romanizedCases.read)("reads $text", (c) => { expect(readRomanized(c.text, words)).toBe(c.expect); });
  it.each(romanizedCases.spells)("$text spells $korean", (c) => { expect(spellsKorean(c.text, c.korean)).toBe(c.expect); });
});

describe("deromanize (shared cases)", () => {
  const lexicon = koreanLexicon(builtInWords as unknown as Word[]);
  it.each(deromanizeCases.cases)("reads $text", (c) => { expect(deromanize(c.text, lexicon)).toBe(c.expect); });
  it.each(deromanizeCases.soundsOut)("$korean sounds out $text", (c) => { expect(soundsOut(c.text, c.korean)).toBe(c.expect); });
});
