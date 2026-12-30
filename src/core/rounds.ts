import type { PracticeMode } from "./drills";
import type { CardForm } from "./englishForms";
import type { Word } from "./models";

// Quick Round on Flashcards, above New Round: the last round again, and the words that were just added to My Words. The same rules as
// Shared/Rounds.swift and Android's core/Rounds.kt; the three share rounds.cases.json.

/** The last round, as the device keeps it: what it asked for, and each card's word and the form it showed. */
export interface LastRound {
  mode: PracticeMode;
  /** Seconds per card; 0 is no timer. */
  seconds: number;
  cards: { word: string; form: CardForm }[];
}

const DAY = 24 * 60 * 60 * 1000;
/** How long a word in My Words counts as new. */
export const NEW_DAYS = 7;

/** Whether a word was added in the last 7 days. */
export const isNew = (addedAt: string, now: Date): boolean => now.getTime() - Date.parse(addedAt) < NEW_DAYS * DAY;

/** The cards of the last round whose words are still there: one that was deleted since is left out. */
export function cardsAgain(last: LastRound | null, words: Word[]): { word: Word; form: CardForm }[] {
  const byID = new Map(words.map((w) => [w.id, w]));
  return (last?.cards ?? []).flatMap(({ word, form }) => { const found = byID.get(word); return found ? [{ word: found, form }] : []; });
}

/** In another order, never the one they were in (with two cards or more). */
export function inNewOrder<T>(cards: T[], random = Math.random): T[] {
  const next = [...cards];
  for (let i = next.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [next[i], next[j]] = [next[j], next[i]];
  }
  return next.length > 1 && next.every((c, i) => c === cards[i]) ? [...next.slice(1), next[0]] : next;
}
