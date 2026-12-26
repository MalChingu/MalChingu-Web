// Suites: guides
// How a guide's overview and a day's notes are read.
import { describe, expect, it } from "vitest";
import { overviewPoints } from "../guideOverview";
import { cellExamples, cellParts, noteBlocks, noteExamples, noteLineParts, noteMeaning, noteRomanization, noteSections, noteWordCount, withoutRomanization, withoutRomanizationText } from "../noteMarkup";
import { isRomanization } from "../romanized";
import { romanize as romanizeKorean } from "../romanizer";
import noteExtrasCases from "./noteExtras.cases.json";
import noteLinesCases from "./noteLines.cases.json";
import noteCases from "./noteMarkup.cases.json";
import noteRomanizationCases from "./noteRomanization.cases.json";

describe("guide overview points (same rules as the app)", () => {
  it("uses one point per line, without bullet markers", () => {
    expect(overviewPoints("- 5 days · 30 min a day\n\n• Days 1–2: past tense\n* Day 5: review"))
      .toEqual(["5 days · 30 min a day", "Days 1–2: past tense", "Day 5: review"]);
  });
  it("splits a paragraph into sentences", () => {
    const text = "A 5-day review of Lesson #12 (e.g. 갔어요). Days 1–2 lock in the past tense. 3 tasks a day! Every night, write 1–2 sentences.";
    expect(overviewPoints(text)).toEqual(["A 5-day review of Lesson #12 (e.g. 갔어요).", "Days 1–2 lock in the past tense.",
      "3 tasks a day!", "Every night, write 1–2 sentences."]);
    expect(overviewPoints("")).toEqual([]);
  });
});

describe("guide notes markup (same cases as the iPhone and Android apps)", () => {
  for (const [i, c] of noteCases.entries()) {
    it(`case ${i + 1}: ${JSON.stringify(c.input.slice(0, 40))}`, () => {
      expect(noteBlocks(c.input)).toEqual(c.blocks);
    });
  }
});

describe("note romanization (shared cases)", () => {
  it.each(noteRomanizationCases.cases)("$line", (c) => {
    expect(noteRomanization(noteBlocks(c.line)[0], romanizeKorean)).toBe(c.expect);
  });
});

describe("note lines (shared cases)", () => {
  it.each(noteLinesCases.noteMeaning)("$form on $line", (c) => {
    expect(noteMeaning(c.form, noteBlocks(c.line)[0], romanizeKorean)).toBe(c.expect);
  });
  const joined = (spans: { text: string }[] | null) => (spans ? spans.map((s) => s.text).join("") : null);
  it.each(noteLinesCases.cases)("$line", (c) => {
    const parts = noteLineParts(noteBlocks(c.line)[0], romanizeKorean);
    expect(parts && { ...(parts.lead ? { lead: joined(parts.lead) } : {}), korean: joined(parts.korean),
      romanization: parts.romanization, english: joined(parts.english) }).toEqual(c.expect);
  });
  it.each(noteLinesCases.cellParts)("cell $cell", (c) => {
    const parts = cellParts(noteBlocks(`| ${c.cell} |\n|---|`)[0].rows![0][0]);
    expect({ korean: joined(parts.korean), romanization: parts.romanization, english: parts.english })
      .toEqual({ korean: c.korean, romanization: c.romanization, english: c.english ?? null });
  });
});

describe("newer guide days (shared cases)", () => {
  it.each(noteLinesCases.cellExamples)("a table cell: $cell", (c) => {
    const found = cellExamples(noteBlocks(`| ${c.cell} |\n|---|`)[0].rows![0][0], romanizeKorean);
    expect(found && found.map((e) => ({ korean: joined(e.korean), romanization: e.romanization, english: joined(e.english) }))).toEqual(c.expect);
  });
  const joined = (spans: { text: string }[] | null) => (spans ? spans.map((s) => s.text).join("") : null);
  it.each(noteExtrasCases.examples)("examples: $line", (c) => {
    const parts = noteExamples(noteBlocks(c.line)[0], romanizeKorean);
    expect(parts && parts.map((e) => ({ ...(e.lead ? { lead: joined(e.lead) } : {}), korean: joined(e.korean),
      romanization: e.romanization, english: joined(e.english) }))).toEqual(c.expect);
  });
  it("a line with one example gives what noteLineParts gives", () => {
    for (const c of noteLinesCases.cases) {
      const block = noteBlocks(c.line)[0];
      const one = noteLineParts(block, romanizeKorean);
      const many = noteExamples(block, romanizeKorean);
      if (one && many?.length === 1) expect(many[0]).toEqual(one);
    }
  });
  it.each(noteExtrasCases.isRomanization)("$text after $korean", (c) => {
    expect(isRomanization(c.text, c.korean, c.likely)).toBe(c.expect);
  });
  it.each(noteExtrasCases.withoutRomanization)("without romanization: $input", (c) => {
    expect(withoutRomanizationText(c.input)).toBe(c.expect);
  });
  it.each(noteExtrasCases.withoutRomanizationSpans)("without romanization (spans): $line", (c) => {
    expect(withoutRomanization(noteBlocks(c.line)[0].spans)).toEqual(c.expect);
  });
  it.each(noteExtrasCases.wordCount)("word count: $text", (c) => { expect(noteWordCount(c.text)).toBe(c.expect); });
  it.each(noteExtrasCases.sections)("sections: $input", (c) => {
    expect(noteSections(noteBlocks(c.input)).map((g) => ({ heading: g.heading ? joined(g.heading.spans) : null, blocks: g.blocks.length })))
      .toEqual(c.expect);
  });
});
