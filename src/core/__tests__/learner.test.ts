// Suites: languages, flashcards, today
import { afterEach, describe, expect, it } from "vitest";
import { answerRight, askableForms, meaningKey, shownAnswers } from "../learner";
import type { CardForm } from "../englishForms";
import type { Word } from "../models";
import { setTexts } from "../text";
import cases from "./learner.cases.json";

afterEach(() => setTexts("en", {}));

describe("answers in the learner's own language", () => {
  for (const { language, word, cards } of cases.answers as { language: string; word: Word; cards: { form?: CardForm; right: string[]; wrong: string[] }[] }[]) {
    for (const { form = "dictionary", right, wrong } of cards) {
      it(`${language}: ${word.id.replace("b-", "")} (${word.meanings.join(", ")}), ${form}`, () => {
        setTexts(language, {});
        expect(right.filter((a) => !answerRight(a, word, form)), "should be right").toEqual([]);
        expect(wrong.filter((a) => answerRight(a, word, form)), "should be wrong").toEqual([]);
      });
    }
  }
});

it("compares meanings in a search", () => {
  for (const { language, text, key } of cases.meaningKeys) {
    setTexts(language, {});
    expect(meaningKey(text), text).toBe(key);
  }
});

it("asks past and present only when their answers are known", () => {
  for (const { language, word, forms } of cases.askable as { language: string; word: Word; forms: CardForm[] }[]) {
    setTexts(language, {});
    expect(askableForms(word, ["dictionary", "past", "present"])).toEqual(forms);
  }
});

it("shows a form's first answers", () => {
  for (const { language, word, form, answers } of cases.shown as { language: string; word: Word; form: CardForm; answers: string[] }[]) {
    setTexts(language, {});
    expect(shownAnswers(word, form)).toEqual(answers);
  }
});
