// Suites: guides
// Practice's six kinds of items: what counts as right.
import { describe, expect, it } from "vitest";
import {
  answerTiles, checkChoice, checkSpoken, checkTiles, choiceRows, itemAnswerText, normalizeAnswer, optionParts, plainItem, practiceKey,
  practiceMode, practiceShuffle, promptBlank, sectionScore, type PracticeItem, type PracticeSection
} from "../practice";
import practiceCases from "./practice.cases.json";

describe("practice (shared cases)", () => {
  it.each(practiceCases.mode)("mode $item.prompt", (c) => { expect(practiceMode(c.item)).toBe(c.expect); });
  it.each(practiceCases.normalize)("normalize $input", (c) => { expect(normalizeAnswer(c.input)).toBe(c.expect); });
  it("normalizes decomposed Hangul", () => {
    expect(practiceCases.nfd.input).not.toBe(practiceCases.nfd.expect);
    expect(normalizeAnswer(practiceCases.nfd.input)).toBe(practiceCases.nfd.expect);
  });
  it.each(practiceCases.spoken)("spoken $heard", (c) => { expect(checkSpoken(c.item as PracticeItem, c.heard)).toBe(c.expect); });
  it.each(practiceCases.choice)("choice $picked", (c) => { expect(checkChoice(c.item as PracticeItem, c.picked)).toBe(c.expect); });
  it.each(practiceCases.options)("option $option, romanization $romanization", (c) => {
    expect(optionParts(c.option, c.romanization)).toEqual(c.expect);
  });
  it.each(practiceCases.rows)("rows $options, romanization $romanization", (c) => { expect(choiceRows(c.options, c.romanization)).toBe(c.expect); });
  it.each(practiceCases.tiles)("tiles $item.answer", (c) => { expect(answerTiles(c.item as PracticeItem)).toEqual(c.expect); });
  it.each(practiceCases.placed)("placed $placed", (c) => { expect(checkTiles(c.item as PracticeItem, c.placed)).toBe(c.expect); });
  it.each(practiceCases.shuffle)("shuffle $seed", (c) => { expect(practiceShuffle(c.list, c.seed)).toEqual(c.expect); });
  it.each(practiceCases.blank)("blank $prompt", (c) => { expect(promptBlank(c.prompt)).toEqual(c.expect); });
  it.each(practiceCases.answerText)("answer text $item.prompt", (c) => { expect(itemAnswerText(c.item as PracticeItem)).toBe(c.expect); });
  it.each(practiceCases.plain)("without marks: $item.prompt", (c) => { expect(plainItem(c.item as PracticeItem)).toEqual(c.expect); });
  it.each(practiceCases.keys)("key $section.$item", (c) => { expect(practiceKey(c.section, c.item)).toBe(c.expect); });
  it.each(practiceCases.score)("score $section.title", (c) => {
    expect(sectionScore(c.section as PracticeSection, c.index, c.attempts as unknown as Record<string, { correct: boolean | null }>)).toEqual(c.expect);
  });
});
