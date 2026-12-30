// Suites: flashcards, today
// Hints, and how much English they show at each level.
import { describe, expect, it } from "vitest";
import { flashcardHint } from "../flashcardHint";
import { hintHasEnglish, hintWords, shortMeaning } from "../hints";
import type { Word } from "../models";
import type { Level } from "../progress";
import { BUILT_IN } from "../wordBank";
import hintCases from "./hints.cases.json";

describe("flashcard hints", () => {
  const go = { hangul: "가다", meanings: ["to go"], tenses: { past: "갔어요", present: "가요", future: "갈 거예요" },
    examples: [{ korean: "학교에 가요.", romanization: "", english: "I go to school." }, { korean: "어제 갔어요.", romanization: "", english: "I went yesterday." }] };
  it("prefers an example with the form on the card", () => {
    expect(flashcardHint(go, "갔어요")).toEqual({ kind: "example", example: go.examples[1] });
    expect(flashcardHint(go, "가다")).toEqual({ kind: "example", example: go.examples[0] });
  });
  it("gives the first syllable in the Past Form drill", () => {
    expect(flashcardHint(go, "가다", "past")).toEqual({ kind: "start", text: "갔" });
  });
  it("falls back to the meaning's first letter", () => {
    expect(flashcardHint({ ...go, examples: [] }, "가다")).toEqual({ kind: "start", text: "g" });
  });
});

describe("English in hints by level (shared cases)", () => {
  it.each(hintCases.english)("$level", (c) => {
    expect([0, 1, 2].map((i) => hintHasEnglish(c.level as Level, i, 3))).toEqual(c.threeHints);
    expect(hintHasEnglish(c.level as Level, 0, 1)).toBe(c.flashcardHint);
  });
  it.each(hintCases.meanings)("short meaning of $meaning", (c) => { expect(shortMeaning(c.meaning)).toBe(c.expect); });
  it.each(hintCases.words)("$sentence asking $target", (c) => {
    const target = BUILT_IN.find((w) => w.hangul === c.target)!;
    expect(hintWords(c.sentence, target, BUILT_IN)).toEqual(c.expect);
  });
});

describe("what a word means in its sentence (shared cases)", () => {
  const shown = (c: { sentence: string; target: string; english: string; words?: string[][] }, id?: string) =>
    hintWords(c.sentence, { ...(BUILT_IN.find((w) => w.hangul === c.target) ?? { hangul: c.target }), ...(id ? { id } : {}) }, BUILT_IN, { english: c.english, words: c.words as [string, string][] }).map((w) => [w.text, w.target ? "*" : w.english]);
  it.each(hintCases.written)("in a guide: $sentence", (c) => { expect(shown(c, "c-1")).toEqual(c.expect); });
  it.each(hintCases.given)("word by word: $words", (c) => { expect(shown(c, "c-1")).toEqual(c.expect); });
  it.each(hintCases.chosen)("built in: $sentence", (c) => { expect(shown(c)).toEqual(c.expect); });
});

describe("hints for a beginner: every word has English except the one being asked about", () => {
  const missing = (as: (w: Word) => Word) => BUILT_IN.flatMap((w) => w.examples.flatMap((ex) => hintWords(ex.korean, as(w), BUILT_IN, ex)
    .filter((hw) => !hw.target && !hw.english && /[가-힣]/.test(hw.text)).map((hw) => `${hw.text} in ${ex.korean}`)));
  it("covers every built-in example sentence", () => { expect(missing((w) => w)).toEqual([]); }, 60_000);
  // Without the forms that were written down for them: by the rules alone, as for a sentence of a guide.
  it("covers them all by the rules too", () => { expect(missing((w) => ({ ...w, id: "c-1" }))).toEqual([]); }, 60_000);
});
