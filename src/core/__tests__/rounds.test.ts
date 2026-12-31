// Suites: flashcards, words
import { afterEach, expect, it } from "vitest";
import type { PracticeMode } from "../drills";
import type { CardForm } from "../englishForms";
import { setLearned, type LearnedCode } from "../learned";
import type { Level, PartOfSpeech, Word } from "../models";
import { cardForms, cardsAgain, choosesForms, countsForWord, inNewOrder, isNew, levelsToPick, practisesForms } from "../rounds";
import { builtInWords } from "../wordBank";
import cases from "./rounds.cases.json";

const word = (id: string) => ({ id }) as Word;
const learning = (code: string) => setLearned(code as LearnedCode, { words: [], sentences: [], forms: {}, endings: "" }, { words: [], sentences: [], glosses: [] });
afterEach(() => { setLearned("ko", null, null); });

it.each(cases.levels)("$level: the levels to pick from, and whether there are forms", ({ level, pick, forms }) => {
  expect(levelsToPick(level as Level)).toEqual(pick);
  expect([practisesForms(level as Level), choosesForms(level as Level)]).toEqual([forms, forms]);
  learning("zh-Hans");   // a guide's 过 (have done) is practised, but its verbs have no past to choose
  expect([practisesForms(level as Level), choosesForms(level as Level)]).toEqual([forms, false]);
});

it.each(cases.cardForms)("a new round: $name", ({ level, types, levels, forms, expect: wanted, ...c }) => {
  if ("learning" in c) learning(c.learning as string);
  const words = cases.words.map((w) => ({ ...w, tenses: w.tenses ? { past: "x", present: "y", future: "z" } : null }) as unknown as Word);
  const choices = { types: types as PartOfSpeech[], levels: levels as Level[], forms: forms as CardForm[] };
  expect(words.map((w) => cardForms(w, level as Level, choices))).toEqual(wanted);
});

it("a Beginner always finds words to move up with", () => {
  const choices = { types: [], levels: [], forms: ["dictionary" as CardForm] };
  const dealt = (level: Level) => builtInWords().filter((w) => cardForms(w, level, choices).length).length;
  // Known words it takes to reach the next level (progress.ts, `estimateLevel`).
  expect(dealt("beginner")).toBeGreaterThan(50 * 2);
  expect(dealt("upperBeginner")).toBeGreaterThan(150 * 2);
  expect(dealt("intermediate")).toBeGreaterThan(400 * 2);
  expect(dealt("advanced")).toBe(1000);
});

it.each(cases.counts)("does it count for the word: $name", ({ asks, form, correct, expect: wanted }) =>
  expect(countsForWord(asks as PracticeMode, form as CardForm, correct)).toBe(wanted));

it.each(cases.isNew)("a word $name", ({ added, now, expect: wanted }) => expect(isNew(added, new Date(now))).toBe(wanted));

it.each(cases.cardsAgain)("the last round again: $name", ({ level, cards, words, expect: wanted }) => {
  const last = cards && { mode: "meaning" as const, seconds: 0, cards: cards.map(([word, form]) => ({ word, form: form as CardForm })) };
  expect(cardsAgain(last, words.map(word), level as Level).map((c) => [c.word.id, c.form])).toEqual(wanted);
});

it.each(cases.inNewOrder)("a new order for $cards", ({ cards, random, expect: wanted }) => {
  const numbers = [...random];
  expect(inNewOrder(cards, () => numbers.shift()!)).toEqual(wanted);
  expect(numbers).toEqual([]);
});

it("keeps every card, and never the same order twice in a row", () => {
  let cards = ["가다", "오다", "먹다", "빵", "물"];
  for (let i = 0; i < 200; i++) {
    const next = inNewOrder(cards);
    expect([...next].sort()).toEqual([...cards].sort());
    expect(next).not.toEqual(cards);
    cards = next;
  }
});
