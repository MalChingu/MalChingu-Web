// Suites: guides, translate, words
// What a Korean form in a text means, from the words someone has.
import { describe, expect, it } from "vitest";
import { gloss } from "../gloss";
import type { Word } from "../models";
import { BUILT_IN } from "../wordBank";
import glossCases from "./gloss.cases.json";

describe("explaining a Korean form in the notes (same cases as the iPhone and Android apps)", () => {
  const words = [...(glossCases.words as Word[]), ...BUILT_IN];
  for (const c of glossCases.cases) {
    it(`${JSON.stringify(c.form)}`, () => {
      const found = gloss(c.form, words);
      expect(found && { ...found, word: found.word?.hangul ?? null }).toEqual(c.gloss);
    });
  }
});
