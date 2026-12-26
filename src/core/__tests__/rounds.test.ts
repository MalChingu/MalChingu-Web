// Suites: flashcards, words
import { expect, it } from "vitest";
import type { CardForm } from "../englishForms";
import type { Word } from "../models";
import { cardsAgain, inNewOrder, isNew } from "../rounds";
import cases from "./rounds.cases.json";

const word = (id: string) => ({ id }) as Word;

it.each(cases.isNew)("a word $name", ({ added, now, expect: wanted }) => expect(isNew(added, new Date(now))).toBe(wanted));

it.each(cases.cardsAgain)("the last round again: $name", ({ cards, words, expect: wanted }) => {
  const last = cards && { mode: "meaning" as const, seconds: 0, cards: cards.map(([word, form]) => ({ word, form: form as CardForm })) };
  expect(cardsAgain(last, words.map(word)).map((c) => [c.word.id, c.form])).toEqual(wanted);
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
