import type { PracticeMode } from "./drills";
import type { CardForm } from "./englishForms";
import { learnedHasForms } from "./learned";
import { askableForms } from "./learner";
import { LEVELS, type Level, type PartOfSpeech, type Word } from "./models";

// Rounds of flashcards. New Round: what there is to choose from at the learner's level, and which words that deals. Quick Round above it: the
// last round again, and the words that were just added to My Words. The same rules as Shared/Rounds.swift and Android's core/Rounds.kt; the
// three share rounds.cases.json.

/** Whether forms are practised at this level: a guide's Past Form, -서 (so) and so on, and Forms in New Round. From Intermediate on, as
 *  answering in a form takes someone who can type the language, and before that they're still getting to know the words. */
export const practisesForms = (level: Level): boolean => LEVELS.indexOf(level) >= LEVELS.indexOf("intermediate");

/** New Round's Forms: not in a language whose verbs don't change. */
export const choosesForms = (level: Level): boolean => practisesForms(level) && learnedHasForms();

const upTo = (level: Level): Level[] => LEVELS.slice(0, LEVELS.indexOf(level) + 1);
/** The levels under Word Level: every one up to the learner's own. A Beginner has nothing to choose from, so it isn't there. */
export const levelsToPick = (level: Level): Level[] => (level === "beginner" ? [] : upTo(level));

export interface RoundChoices { types: PartOfSpeech[]; levels: Level[]; forms: CardForm[] }
/** The forms that a word's card can show in a new round; none when the word stays out of it. Levels and forms are only for the built-in words:
 *  of the levels picked, or of all up to the learner's own. Their own words are in whatever their level, as they were added. */
export function cardForms(word: Word, level: Level, { types, levels, forms }: RoundChoices): CardForm[] {
  if (types.length && !types.includes(word.pos)) return [];
  if (!word.id.startsWith("b-")) return ["dictionary"];
  const picked = levels.filter((l) => levelsToPick(level).includes(l));
  if (word.level && !(picked.length ? picked : upTo(level)).includes(word.level)) return [];
  return choosesForms(level) ? askableForms(word, forms) : ["dictionary"];
}

/** Whether an answer counts for the word's own streak: only what the word means does. In a guide's Past Form the card already says that, and
 *  getting 갔어요 wrong doesn't mean they've forgotten 가다. Every answer counts for the day. */
export const countsForWord = (mode: PracticeMode, form: CardForm, correct: boolean): boolean =>
  mode === "meaning" && (form === "dictionary" || correct);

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

/** The cards of the last round whose words are still there: one that was deleted since is left out. Where forms aren't practised, each shows
 *  the word itself. */
export function cardsAgain(last: LastRound | null, words: Word[], level: Level): { word: Word; form: CardForm }[] {
  const byID = new Map(words.map((w) => [w.id, w])), forms = practisesForms(level);
  return (last?.cards ?? []).flatMap(({ word, form }) => { const found = byID.get(word); return found ? [{ word: found, form: forms ? form : "dictionary" }] : []; });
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
