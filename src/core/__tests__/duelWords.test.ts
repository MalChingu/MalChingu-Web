// Suites: friends, max, languages
import { afterEach, describe, expect, it } from "vitest";
import { duelPool, saidIn, wordIn } from "../duelWords";
import list from "../duelWords.json";
import type { Word } from "../models";
import { setTexts } from "../text";
import { BUILT_IN, builtInWord, builtInWords, englishTexts, setWordTexts, type WordText } from "../wordBank";
import { answerRight } from "../learner";
import cases from "./duelWords.cases.json";

const files = import.meta.glob<{ words: Record<string, WordText> }>("../languages/*.words.json", { import: "default", eager: true });
const ENGLISH = englishTexts(), textsOf = (code: string): Record<string, WordText> => files[`../languages/${code}.words.json`]?.words ?? ENGLISH;
const CODES = ["en", "it", "es", "zh-Hans", "ja"];
const word = (hangul: string): Word => builtInWord(`b-${hangul}`)!;

afterEach(() => { setWordTexts(null); setTexts("en", {}, "en"); });

describe("a duel between people who learn different languages", () => {
  it.each(cases.pool)("picks from the words that are clear in all of $learning", ({ learning, words, expected }) => {
    expect(duelPool(words.map(word), learning).map((w) => w.hangul)).toEqual(expected);
  });

  it.each(cases.cards)("$word for someone who learns $learning and speaks $speaks", ({ word: hangul, learning, speaks, shown, romanization, meanings, kana, example, means }) => {
    setWordTexts(speaks === "en" || speaks === "ko" ? null : textsOf(speaks));
    const card = wordIn(word(hangul), learning, speaks, textsOf(learning), builtInWords());
    expect(card).toMatchObject({ id: `b-${hangul}`, hangul: shown, romanization, meanings });
    expect(card.learning).toBe(learning === "ko" ? undefined : learning);
    if (kana) expect(card.forms?.dictionary).toEqual(kana);
    if (example) expect(card.examples[0]).toMatchObject({ korean: example, english: means });
    // What it means is right, however it's shown.
    setTexts(speaks, {}, speaks);
    expect(answerRight(meanings[0], card)).toBe(true);
    expect(answerRight("zzz", card)).toBe(false);
  });
});

// Tools/languages/duel-words.mjs in the iPhone repo makes the list. When a word or its translation changes, run it again.
describe("the words that are clear in every language", () => {
  const pos = new Map(BUILT_IN.map((w) => [w.hangul, w.pos])), said = (hangul: string, code: string) => saidIn(textsOf(code)[hangul], pos.get(hangul)!);
  const plain = (text: string) => text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/^to /, "").trim();

  it("are enough to play with, and built in", () => {
    expect(list.length).toBeGreaterThan(400);
    expect(list.filter((hangul) => !builtInWord(`b-${hangul}`))).toEqual([]);
    expect(new Set(list).size).toBe(list.length);
  });
  it.each(CODES)("say one short thing each in %s, never the same", (code) => {
    const all = list.map((hangul) => said(hangul, code));
    expect(all.filter((text) => /[()（）/…]/.test(text) || text.length > 30)).toEqual([]);
    expect(all.filter((text, n) => all.findIndex((other) => plain(other) === plain(text)) !== n)).toEqual([]);
  });
  it("aren't written the same in two languages, which would give the answer away", () => {
    const given = list.filter((hangul) => {
      const shown = CODES.map((code) => plain(said(hangul, code))), means = CODES.map((code) => textsOf(code)[hangul].meanings.map(plain));
      return shown.some((word, a) => means.some((meanings, b) => a !== b && meanings.includes(word)));
    });
    expect(given).toEqual([]);
  });
});
