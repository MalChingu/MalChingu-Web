// Friends: usernames, friend requests and the two kinds of challenge (a Flashcard Duel and a Day Challenge), with one
// friend or several.
// The rules here are shared with the iPhone/iPad app (Shared/Friends.swift) and the Android app (core/Friends.kt);
// friends.cases.json checks that all three agree.

import type { Word } from "./models";
import type { Level } from "./progress";
import { romanize } from "./romanizer";
import { listText, msg, t } from "./text";

/** A row of `my_friends()`: a friend, or a request either way. An outgoing request by email has only `email`. */
export interface FriendRow {
  id: string;
  user_id: string | null;
  direction: "incoming" | "outgoing";
  status: "pending" | "accepted";
  username: string | null;
  name: string | null;
  avatar: string | null;
  level: Level | null;
  email: string | null;
  created_at: string;
  /** The language they're learning, once they've accepted (missing from an older server). */
  learning?: string | null;
}

/** A row of `my_challenges()`. `friend_*`, `their_*` and `sent` are about the first other player (host first), as
 *  before groups; `players` lists everyone. Duel: others' scores only once everyone has played. Challenge: everyone's
 *  answers in its days. */
export interface ChallengeRow {
  id: string;
  kind: "duel" | "week";
  status: "pending" | "active";
  /** Whether you sent it. */
  sent: boolean;
  friend_id: string;
  friend_username: string | null;
  friend_name: string | null;
  friend_avatar: string | null;
  words: string[] | null;
  start_day: string | null;
  end_day: string | null;
  my_score: number | null;
  their_score: number | null;
  my_done: boolean;
  their_done: boolean;
  my_correct: number;
  my_total: number;
  their_correct: number;
  their_total: number;
  created_at: string;
  /** Duel: your answers once you've played, theirs once both have. */
  my_answers?: DuelAnswer[] | null;
  their_answers?: DuelAnswer[] | null;
  /** Everyone in it, host first (missing from an older server). */
  players?: ChallengePlayer[];
  /** The rules it's played by, copied from the host's settings when it started (see core/challengeSettings). */
  settings?: Record<string, unknown> | null;
}

/** One player of a duel or challenge. Others' `score` and `answers` only once everyone has played a duel. */
export interface ChallengePlayer {
  user_id: string;
  me: boolean;
  host: boolean;
  name: string | null;
  username: string | null;
  avatar: string | null;
  accepted: boolean;
  done: boolean;
  score: number | null;
  answers?: DuelAnswer[] | null;
  correct: number;
  total: number;
  /** The language they played the duel in, or until then the one they're learning (missing from an older server). */
  learning?: string | null;
}

/** One card of a duel as played: the word, what was typed (empty for "I don't know") and whether it was right. */
export interface DuelAnswer { word_id: string; answer: string; correct: boolean }

/** A row of `friend_stats()`: your record against one friend. */
export interface FriendStatsRow {
  friend_id: string;
  duel_wins: number; duel_losses: number; duel_ties: number;
  week_wins: number; week_losses: number; week_ties: number;
}

/** A record as shown on a friend's page: "3W · 1L · 1T", leaving out ties when there are none. */
export function recordLine(wins: number, losses: number, ties: number): string {
  return [t("{n}W|wins, short", { n: wins }), t("{n}L|losses, short", { n: losses }), ...(ties ? [t("{n}T|ties, short", { n: ties })] : [])].join(" · ");
}

/** A row of `my_blocks()`: someone you blocked. */
export interface BlockRow { user_id: string; username: string | null; name: string | null; avatar: string | null; created_at: string }

/** A row of `search_users()`: what anyone signed in can see. */
export interface UserSearchRow { user_id: string; username: string; name?: string | null; avatar: string | null; level: Level }

/** 3–20 lowercase letters, digits, dots or underscores, starting with a letter or digit (the database's rule). */
export const USERNAME_PATTERN = /^[a-z0-9][a-z0-9_.]{2,19}$/;
export const isValidUsername = (name: string) => USERNAME_PATTERN.test(name);
/** What a typed username is stored as: trimmed, without a leading @, lowercase. */
export const normalizeUsername = (typed: string) => typed.trim().replace(/^@+/, "").toLowerCase();
/** Whether the add box holds an email address rather than a username. */
export const looksLikeEmail = (typed: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(typed.trim());

/** A username to suggest from a name: its letters and digits (Hangul romanized, accents dropped), lowercase, at most
 *  16 characters. "learner" when that leaves fewer than 3. */
export function usernameBase(name: string): string {
  const latin = /[가-힣]/.test(name) ? romanize(name) : name;
  const base = latin.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 16);
  return base.length >= 3 ? base : "learner";
}

/** Suggestions to try in turn: the base, then the base with two digits (10–99). "learner" always gets digits. */
export function usernameCandidates(name: string, count = 6, random: () => number = Math.random): string[] {
  const base = usernameBase(name);
  const out = new Set(base === "learner" ? [] : [base]);
  for (let i = 0; out.size < count && i < count * 4; i++) out.add(`${base}${10 + Math.floor(random() * 90)}`);
  return [...out];
}

/** The 10 words of a new duel: built-in words only (both players have them), picked at random. */
export function pickDuelWords(pool: Word[], count = 10, random: () => number = Math.random): Word[] {
  const words = pool.filter((w) => w.id.startsWith("b-"));
  for (let i = words.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [words[i], words[j]] = [words[j], words[i]];
  }
  return words.slice(0, count);
}

export type Winner = "me" | "them" | "tie";

/** Days from `from` to `to` (both "yyyy-mm-dd"). */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

/** Where a challenge of `days` days (3, 7 or 14) is on `today`: running with days left (today counts), or finished. */
export function weekStatus(endDay: string, today: string, days = 7): { kind: "running"; daysLeft: number } | { kind: "finished" } {
  const left = daysBetween(today, endDay) + 1;
  return left > 0 ? { kind: "running", daysLeft: Math.min(left, days) } : { kind: "finished" };
}

/** A challenge's length in days: from its settings, else from its start and end, else 7. */
export function challengeDays(c: Pick<ChallengeRow, "settings" | "start_day" | "end_day">): number {
  const days = c.settings?.days;
  if (typeof days === "number" && days > 0) return days;
  return c.start_day && c.end_day ? daysBetween(c.start_day, c.end_day) + 1 : 7;
}

/** Places in a duel: 1 + how many scored higher, so equal scores share a place ([4, 4, 3] → [1, 1, 3]). */
export const duelPlaces = (scores: number[]): number[] => scores.map((s) => 1 + scores.filter((o) => o > s).length);

/** Places in a challenge: 1 + how many got a higher share right (as weekWinner), so equal shares share a place. */
export function weekPlaces(results: { correct: number; total: number }[]): number[] {
  return results.map((r) => 1 + results.filter((o) => weekWinner(o.correct, o.total, r.correct, r.total) === "me").length);
}

/** Everyone in a duel or challenge, host first: `players`, or (from an older server) you and the one friend. */
export function challengePlayers(c: ChallengeRow): ChallengePlayer[] {
  if (c.players?.length) return c.players;
  const me: ChallengePlayer = { user_id: "", me: true, host: c.sent, name: null, username: null, avatar: null, accepted: true,
    done: c.my_done, score: c.my_score, answers: c.my_answers, correct: c.my_correct, total: c.my_total };
  const them: ChallengePlayer = { user_id: c.friend_id, me: false, host: !c.sent, name: c.friend_name, username: c.friend_username,
    avatar: c.friend_avatar, accepted: c.status === "active" || !c.sent, done: c.their_done, score: c.their_score,
    answers: c.their_answers, correct: c.their_correct, total: c.their_total };
  return c.sent ? [me, them] : [them, me];
}

/** Whether a friend is in a duel or challenge. */
export const challengeIncludes = (c: ChallengeRow, userID: string | null) =>
  !!userID && challengePlayers(c).some((p) => !p.me && p.user_id === userID);

/** Whether everyone has played a duel. */
export const duelFinished = (c: ChallengeRow) => challengePlayers(c).every((p) => p.done);

/** The other players' names, for "with Ana, Ben and Cal". */
export const namesLine = (names: string[]): string => listText(names);

/** Correct out of answered, as a whole percent; null with no answers. */
export const percent = (correct: number, total: number): number | null =>
  total > 0 ? Math.round((correct / total) * 100) : null;

/** The 7-Day Challenge winner: the higher share of answers correct (exactly, not rounded). No answers counts as 0%. */
export function weekWinner(myCorrect: number, myTotal: number, theirCorrect: number, theirTotal: number): Winner {
  // Cross-multiplied, so 1/3 and 2/6 tie exactly.
  const a = myTotal > 0 ? myCorrect * Math.max(theirTotal, 1) : 0;
  const b = theirTotal > 0 ? theirCorrect * Math.max(myTotal, 1) : 0;
  return a === b ? "tie" : a > b ? "me" : "them";
}

export function duelWinner(mine: number, theirs: number): Winner {
  return mine === theirs ? "tie" : mine > theirs ? "me" : "them";
}

/** Whether a challenge is waiting on you: a duel you haven't played, or a 7-Day Challenge sent to you. */
export function challengeNeedsMe(c: Pick<ChallengeRow, "kind" | "status" | "sent" | "my_done" | "players">): boolean {
  if (c.kind === "duel") return !c.my_done;
  if (c.status !== "pending") return false;
  const me = c.players?.find((p) => p.me);
  return me ? !me.accepted : !c.sent;
}

/** The name to show for a friend: their name, else @username, else the email a request went to. */
export function friendLabel(f: Pick<FriendRow, "name" | "username" | "email">): string {
  return f.name?.trim() || (f.username ? `@${f.username}` : f.email ?? t("Friend"));
}

/** The first word of a friend's label, for the small caption under their picture. */
export function shortLabel(f: Pick<FriendRow, "name" | "username" | "email">): string {
  const name = f.name?.trim();
  return name ? name.split(/\s+/)[0] : f.username ? `@${f.username}` : f.email?.split("@")[0] ?? t("Friend");
}

/** The longest name a friends row shows whole, in characters; a longer one is cut to 11 and "…". */
export const CAPTION_MAX = 12;

/** A wide character (Hangul, CJK, kana) takes about two letters' room in a caption. */
const isWide = (c: string) => /[\u1100-\u11FF\u3040-\u30FF\u3130-\u318F\u3400-\u9FFF\uAC00-\uD7AF\uF900-\uFAFF]/.test(c);

/** A friend's caption under their picture in a friends row: the label whole up to 12 characters (else 11 and "…"),
 *  and its text size (px on the web, sp on Android, pt on Apple), smaller for a longer label so it fits the 68-wide
 *  caption without being cut. Shared with the other apps (friends.cases.json, "captions"). */
export function friendCaption(label: string): { text: string; size: number } {
  const chars = Array.from(label.trim());
  const text = chars.length > CAPTION_MAX ? chars.slice(0, CAPTION_MAX - 1).join("") + "…" : chars.join("");
  const units = Array.from(text).reduce((n, c) => n + (isWide(c) ? 2 : 1), 0);
  const size = units <= 7 ? 12 : units <= 8 ? 11 : units <= 10 ? 10 : units <= 12 ? 9 : 8;
  return { text, size };
}

/** Friends first in the row: requests to you, then friends, then requests you sent; oldest first within each. */
export function orderFriends<T extends Pick<FriendRow, "direction" | "status" | "created_at">>(rows: T[]): T[] {
  const rank = (f: T) => f.status === "accepted" ? 1 : f.direction === "incoming" ? 0 : 2;
  return [...rows].sort((a, b) => rank(a) - rank(b) || a.created_at.localeCompare(b.created_at));
}

/** Why a friend is reported (the database's report_user takes the value). The iPhone/iPad and Android apps list the
 *  same four, in this order. */
export type ReportReason = "name" | "picture" | "harassment" | "other";
export const REPORT_REASONS: { value: ReportReason; label: string }[] = [
  { value: "name", label: msg("Inappropriate name or username") },
  { value: "picture", label: msg("Inappropriate picture") },
  { value: "harassment", label: msg("Harassment or spam") },
  { value: "other", label: msg("Something else") },
];
