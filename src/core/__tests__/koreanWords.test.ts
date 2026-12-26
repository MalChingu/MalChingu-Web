// Suites: flashcards, today, voice
// Forms of Korean words, spoken and typed.
import { describe, expect, it } from "vitest";
import { acceptedForForm, englishForms, formAnswerRight, formsFor, shownForForm } from "../englishForms";
import { expectedSpeech, formInSentence, koreanWordGaps, pastFormRight, saidRight } from "../koreanWords";
import type { PartOfSpeech } from "../models";
import { BUILT_IN } from "../wordBank";
import englishCases from "./english.cases.json";
import wordCases from "./word.cases.json";

describe("Korean word helpers (same cases as the iPhone and Android apps)", () => {
  it("finds the gaps between Korean words", () => {
    for (const c of wordCases.gaps) expect(koreanWordGaps(c.text), c.text).toEqual(c.gaps);
  });
  it("checks spoken answers", () => {
    for (const c of wordCases.spoken) {
      const question = "question" in c ? (c.question as string) : "";
      expect(saidRight(c.spoken, c.answer, question), `${c.spoken} / ${c.answer}`).toBe(c.right);
    }
  });
  it("tells the recogniser what to listen for", () => {
    for (const c of wordCases.expected) expect(expectedSpeech(c.question, c.answer), c.answer).toEqual(c.phrases);
  });
  it("checks past forms", () => {
    for (const c of wordCases.past) expect(pastFormRight(c.given, c.past), c.given).toBe(c.right);
  });
  it("finds the word's form in an example", () => {
    for (const c of wordCases.highlight) expect(formInSentence(c.sentence, c.word), c.sentence).toEqual(c.range);
  });
});

describe("English for past and present forms (shared cases)", () => {
  it("conjugates each meaning", () => {
    for (const c of englishCases.forms) {
      expect(englishForms(c.meaning, c.pos as PartOfSpeech), c.meaning).toEqual({ past: c.past, present: c.present });
    }
  });
  it("checks typed meanings for a form", () => {
    for (const c of englishCases.answers) {
      const word = { meanings: c.meanings, pos: c.pos as PartOfSpeech };
      expect(formAnswerRight(c.given, word, c.form as "past" | "present"), `${c.given} (${c.form})`).toBe(c.right);
    }
  });
  it("shows the first form of each meaning", () => {
    for (const c of englishCases.shown) {
      expect(shownForForm({ meanings: c.meanings, pos: c.pos as PartOfSpeech }, c.form as "past" | "present")).toEqual(c.shown);
    }
  });
  it("gives every built-in verb and adjective a past and present", () => {
    const conjugated = BUILT_IN.filter((w) => w.pos === "verb" || w.pos === "adjective");
    expect(conjugated.length).toBe(442);
    for (const w of conjugated) {
      expect(acceptedForForm(w, "past").length, w.hangul).toBeGreaterThan(0);
      expect(acceptedForForm(w, "present").length, w.hangul).toBeGreaterThan(0);
      expect(formsFor(w, ["past", "present"]), w.hangul).toEqual(["past", "present"]);
    }
    expect(formsFor({ pos: "noun", tenses: null }, ["dictionary", "past"])).toEqual(["dictionary"]);
  });
});
