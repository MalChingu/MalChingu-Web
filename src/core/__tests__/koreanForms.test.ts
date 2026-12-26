// Suites: flashcards, guides
// Which word a form in a sentence comes from, and which of a word's meanings a translation uses.
import { afterEach, expect, it } from "vitest";
import { glossInSentence } from "../gloss";
import { koreanForm, koreanNumber } from "../koreanForms";
import { meaningIn, meantIn } from "../meaningIn";
import { setTexts } from "../text";
import { BUILT_IN } from "../wordBank";
import cases from "./koreanForms.cases.json";

afterEach(() => setTexts("en", {}, "en"));

it.each(cases.forms)("$form is $word", (c) => {
  const found = koreanForm(c.form, BUILT_IN);
  expect(found && { word: found.word.hangul, ending: found.ending, says: found.says }).toEqual({ word: c.word, ending: c.ending, says: c.says });
  expect(glossInSentence(c.form, BUILT_IN)?.meaning).toBe(c.gloss);
});
it.each(cases.none)("%s is nothing it knows", (form) => { expect(koreanForm(form, BUILT_IN)).toBeNull(); });
it.each(cases.numbers)("$text is $value", (c) => { expect(koreanNumber(c.text) ?? { value: null, rest: "" }).toEqual({ value: c.value, rest: c.rest }); });
it.each(cases.meant)("$meaning in $translation: $there", (c) => { setTexts(c.language, {}, c.language); expect(meaningIn(c.meaning, c.translation)).toBe(c.there); });

it("puts the meaning that's used first, the longer one when it has the other in it, and both when none is", () => {
  const word = (hangul: string, ...meanings: string[]) => ({ ...BUILT_IN[0], hangul, meanings });
  expect(meantIn([word("차", "car", "tea")], "I will drink tea.")[0].meanings).toEqual(["tea", "car"]);
  expect(meantIn([word("눈", "snow", "eye")], "He avoids my gaze.")[0].meanings).toEqual(["snow / eye"]);
  expect(meantIn([word("길", "road", "way")], "I got lost.")[0].meanings).toEqual(["road", "way"]);
  setTexts("ja", {}, "ja");
  expect(meantIn([word("아침", "朝", "朝ごはん")], "私は朝ごはんを食べます。")[0].meanings[0]).toBe("朝ごはん");
  expect(meantIn([word("아침", "朝", "朝ごはん")], "朝、コーヒーを飲みます。")[0].meanings[0]).toBe("朝");
});
