// Challenge settings: how a Flashcard Duel or a Day Challenge is played. Each person chooses theirs (⚙ in Challenge
// Friend, saved as `profiles.challenge_settings`, only what differs from the default); when a duel or challenge
// starts, the database copies the host's onto it (`challenges.settings`), so every player plays by the same rules.
//
//   duel:      { v, hints, seconds, cards }   (cards = how many words; the duel's words are the truth)
//   challenge: { v, days }
//
// `v` is the rules version. An app that knows a lower version can't play by those rules, so it shows "Update Korimal
// to play this duel" instead (challengePlayable). To add a setting: add it here, in the iPhone/iPad and Android
// copies, to the database's private.challenge_settings_for, bump CHALLENGE_RULES and `v`, and add cases to
// challengeSettings.cases.json.

import { t } from "./text";

export interface ChallengeSettings {
  /** Hints on each duel card, like flashcards. */
  hints: boolean;
  /** Seconds per duel card; 0 is no timer. */
  seconds: number;
  /** Cards (words) in a duel. */
  cards: number;
  /** Days in a challenge. */
  days: number;
}

export const CHALLENGE_DEFAULTS: ChallengeSettings = { hints: false, seconds: 0, cards: 10, days: 7 };
export const CHALLENGE_OPTIONS = { seconds: [0, 10, 20, 30], cards: [5, 10, 15, 20], days: [3, 7, 14] } as const;
/** The highest rules version this app plays by. */
export const CHALLENGE_RULES = 1;

const pick = (value: unknown, options: readonly number[], fallback: number) =>
  typeof value === "number" && options.includes(value) ? value : fallback;

/** Settings from a stored object (a profile's or a challenge's): anything missing or not one of the options is the
 *  default. */
export function readChallengeSettings(raw: unknown): ChallengeSettings {
  const o = raw && typeof raw === "object" && !Array.isArray(raw) ? raw as Record<string, unknown> : {};
  return {
    hints: typeof o.hints === "boolean" ? o.hints : CHALLENGE_DEFAULTS.hints,
    seconds: pick(o.seconds, CHALLENGE_OPTIONS.seconds, CHALLENGE_DEFAULTS.seconds),
    cards: pick(o.cards, CHALLENGE_OPTIONS.cards, CHALLENGE_DEFAULTS.cards),
    days: pick(o.days, CHALLENGE_OPTIONS.days, CHALLENGE_DEFAULTS.days),
  };
}

/** What a profile stores: only the settings that differ from the default, in a fixed order. */
export function writeChallengeSettings(s: ChallengeSettings): Record<string, boolean | number> {
  const out: Record<string, boolean | number> = {};
  for (const key of ["hints", "seconds", "cards", "days"] as const) if (s[key] !== CHALLENGE_DEFAULTS[key]) out[key] = s[key];
  return out;
}

/** Whether this app can play a duel or challenge by its rules (`v` missing is the old rules, 0). */
export function challengePlayable(raw: unknown): boolean {
  const v = raw && typeof raw === "object" ? (raw as Record<string, unknown>).v : undefined;
  return typeof v !== "number" || v <= CHALLENGE_RULES;
}

/** A duel's rules in a line: "10 cards · 20 s a card · hints". */
export function duelRulesLine(s: Pick<ChallengeSettings, "cards" | "seconds" | "hints">): string {
  return [t("{n} cards", { n: s.cards }), ...(s.seconds ? [t("{n} s a card", { n: s.seconds })] : []), ...(s.hints ? [t("hints")] : [])].join(" · ");
}

/** "3-Day Endurance Challenge", "7-Day Endurance Challenge" or "14-Day Endurance Challenge". */
export const challengeTitle = (days: number) => t("{n}-Day Endurance Challenge", { n: days });
