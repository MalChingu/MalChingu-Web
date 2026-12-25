// Suites: flashcards, today
// Hints, and how much English they show at each level.
import { describe, expect, it } from "vitest";
import { flashcardHint } from "../flashcardHint";
import { hintHasEnglish, hintWords, shortMeaning } from "../hints";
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
    expect(flashcardHint(go, "가다", true)).toEqual({ kind: "start", text: "갔" });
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

describe("hints for a beginner: every word has English except the one being asked about", () => {
  it("covers every built-in example sentence", () => {
    const missing: string[] = [];
    for (const w of BUILT_IN) for (const ex of w.examples ?? []) {
      for (const hw of hintWords(ex.korean, w, BUILT_IN)) {
        if (!hw.target && hw.english === null && /[가-힣]/.test(hw.text)) missing.push(`${hw.text} in ${ex.korean}`);
      }
    }
    expect(missing).toEqual([]);
  });
});
