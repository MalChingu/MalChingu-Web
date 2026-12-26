// A guide day's Practice: sections of exercises with an answer key, written by Claude through the connector.
// The same rules as Shared/Practice.swift and Android's core/Practice.kt; the three share practice.cases.json.
//
// Nothing needs typing (many learners have no Korean keyboard). Each item has a mode:
// - "choice": pick one of `options` (2–4); right when it's `answer`. Shown as chips, or as rows when an option is a
//   sentence or has romanization (`choiceRows`); the pick fills the prompt's blank ("__") when it has one.
// - "tiles": tap word tiles into the right order to build `answer`. The tiles are `tiles`, or `answer` split on
//   spaces, shuffled in with `distractors` (trap pieces); trap tiles left over don't matter.
// - "speak": say it; right when what was heard matches one of `answers` (`normalizeAnswer`). Shown as "reveal" where
//   speech isn't available.
// - "reveal": tap to see `answer`, then mark it ✓ or ✗.
// - "free": open writing (typed or said), checked in Translate. Not scored; `answers` are sample answers.
// A section's score ("X / Y correct") counts every item but free ones whose latest attempt was right.

import { OWN_LETTER } from "./koreanWords";
import { learnedCode, learnedSaid, learnedUnspaced, piecesOf } from "./learned";
import { cellParts, withoutRomanizationText } from "./noteMarkup";

export type PracticeMode = "choice" | "tiles" | "speak" | "reveal" | "free";
export const PRACTICE_MODES: PracticeMode[] = ["choice", "tiles", "speak", "reveal", "free"];
export interface PracticeItem {
  prompt: string;
  /** One of PracticeMode; older guides have "type" (now shown as speak). */
  mode?: string;
  hint?: string;
  /** choice: what to pick from. */
  options?: string[];
  /** choice: the right option; tiles: the whole sentence; reveal: the answer shown. */
  answer?: string;
  /** speak: the accepted answers; free: sample answers (older items: every mode's answers). */
  answers?: string[];
  /** tiles: the pieces, when not simply `answer` split on spaces. */
  tiles?: string[];
  /** tiles: 1–3 trap pieces. */
  distractors?: string[];
}
export interface PracticeSection { title: string; instructions?: string; items: PracticeItem[] }
/** The latest attempt at an item: the pick, tiles, words heard or writing ("" for reveal), whether it was right (null
 *  for free), and how many times it was tried. */
export interface PracticeAttempt { answer: string; correct: boolean | null; tries: number }

/** An item's mode. An older typed item ("type", or no mode) is said instead (speak); an unknown one (from a newer
 *  connector) is shown as reveal. */
export function practiceMode(item: Pick<PracticeItem, "mode">): PracticeMode {
  const mode = item.mode;
  if (mode === undefined || mode === null || mode === "type") return "speak";
  return (PRACTICE_MODES as string[]).includes(mode) ? (mode as PracticeMode) : "reveal";
}

/** An item's key in saved attempts: section and item, counted from 1 ("2.5" is section 2's fifth item). */
export function practiceKey(section: number, item: number): string {
  return `${section + 1}.${item + 1}`;
}

const IN_BRACKETS = new RegExp(String.raw`\s*[(（][^()（）가-힣]*${OWN_LETTER}[^()（）가-힣]*[)）]`, "gu");

/** An answer as it's compared: one Unicode form (NFC), "(romanization)" in brackets dropped, lower case, and every
 *  punctuation mark (and ~) and space taken out, since speech recognition often gets Korean spacing wrong. */
export function normalizeAnswer(text: string): string {
  return text
    .normalize("NFC")
    .replace(IN_BRACKETS, "")
    .toLowerCase()
    .replace(/[\p{P}~～]/gu, "")
    .replace(/\s+/gu, "");
}

/** The answers a spoken item accepts: `answers`, or its one `answer`. */
export function spokenAnswers(item: PracticeItem): string[] {
  return item.answers?.length ? item.answers : item.answer ? [item.answer] : [];
}

/** Whether a spoken answer is right: any of the recogniser's guesses matches any accepted answer once both are
 *  normalized. Null when nothing was heard. */
export function checkSpoken(item: PracticeItem, heard: string[]): boolean | null {
  if (learnedCode() !== "ko") {
    const said = heard.filter((h) => /[\p{L}\p{N}]/u.test(h));
    return said.length ? said.some((h) => spokenAnswers(item).some((a) => learnedSaid(h, a))) : null;
  }
  const said = heard.map(normalizeAnswer).filter((h) => h.length > 0);
  if (said.length === 0) return null;
  const accepted = spokenAnswers(item).map(normalizeAnswer).filter((a) => a.length > 0);
  return said.some((h) => accepted.includes(h));
}

/** Whether a picked option is the right one. */
export function checkChoice(item: PracticeItem, picked: string): boolean {
  return picked.trim() === (item.answer ?? "").trim();
}

/** What an option shows: its text, and the romanization in brackets at its end ("Translate: …" options have it), which
 *  goes on a line of its own under the Korean. With the guide's Show Romanization off, just the text. A meaning in
 *  brackets is part of the text. */
export function optionParts(option: string, romanization = true): { text: string; romanization: string | null } {
  const parts = cellParts([{ kind: "text", text: option.trim() }]);
  const text = parts.english ? option.trim() : parts.korean.map((s) => s.text).join("").trim();
  return romanization ? { text, romanization: parts.romanization } : { text: withoutRomanizationText(text), romanization: null };
}

/** The most characters an option can have and still be a chip. A Korean, Japanese or Chinese one is as wide as two of our letters. */
export const CHIP_MAX = 10;
const chipMax = () => (learnedCode() === "ko" || learnedUnspaced() ? CHIP_MAX : 18);

/** Whether a choice item's options show as rows across the card, one under another, instead of chips: when any of them
 *  is longer than a chip or has a romanization line. */
export function choiceRows(options: string[], romanization = true): boolean {
  return options.some((o) => {
    const parts = optionParts(o, romanization);
    return parts.romanization !== null || parts.text.length > chipMax();
  });
}

const TRAILING = /[.?!,~…。？！，、～]+$/u;

/** A tiles item's pieces in the right order: `tiles`, or `answer` split on spaces, each without the punctuation at its
 *  end ("샀어요." → "샀어요"). */
export function answerTiles(item: PracticeItem): string[] {
  const given = (item.tiles ?? []).map((t) => t.trim()).filter((t) => t.length > 0);
  if (given.length) return given;
  if (learnedUnspaced()) return piecesOf(item.answer ?? "").map((p) => p.text);
  return (item.answer ?? "").trim().split(/\s+/u).map((t) => t.replace(TRAILING, "")).filter((t) => t.length > 0);
}

/** Every tile to tap, shuffled the same way on every device and visit: the answer's pieces and the trap pieces. */
export function practiceTiles(item: PracticeItem, seed: string): string[] {
  const traps = (item.distractors ?? []).map((t) => t.trim()).filter((t) => t.length > 0);
  return practiceShuffle([...answerTiles(item), ...traps], seed);
}

/** Whether tiles were placed in the right order: exactly the answer's pieces. Trap tiles left over don't matter; one
 *  placed makes it wrong. */
export function checkTiles(item: PracticeItem, placed: string[]): boolean {
  const tiles = answerTiles(item);
  return placed.length === tiles.length && placed.every((t, i) => t === tiles[i]);
}

/** The prompt around its blank (the first run of two or more underscores, as in "집__ 있어요"), or null without one. */
export function promptBlank(prompt: string): [string, string] | null {
  const m = /_{2,}/.exec(prompt);
  return m ? [prompt.slice(0, m.index), prompt.slice(m.index + m[0].length)] : null;
}

/** The answer an item shows (after a wrong try, on reveal, as a sample). */
export function itemAnswerText(item: PracticeItem): string {
  const mode = practiceMode(item);
  if (mode === "speak" || mode === "free") return spokenAnswers(item).join(" · ");
  return item.answer ?? (item.answers ?? []).join(" · ");
}

/** A section's score: how many of its items (all but free writing) were right at their latest attempt, out of how
 *  many such items it has. `section` is the section's index; attempts are keyed by `practiceKey`. */
export function sectionScore(section: PracticeSection, index: number,
  attempts: Record<string, Pick<PracticeAttempt, "correct">>): { correct: number; total: number } {
  let correct = 0, total = 0;
  section.items.forEach((item, i) => {
    if (practiceMode(item) === "free") return;
    total++;
    if (attempts[practiceKey(index, i)]?.correct === true) correct++;
  });
  return { correct, total };
}

/** A list in an order fixed by `seed` (the same in every app): FNV-1a of the seed's UTF-8 bytes seeds mulberry32,
 *  which drives a Fisher–Yates shuffle (j = next % (i + 1)). If that leaves the list as it was and it has two different
 *  values or more, the first moves to the end, so the answer is never already in order. */
export function practiceShuffle<T>(list: T[], seed: string): T[] {
  let hash = 0x811c9dc5;
  for (const byte of new TextEncoder().encode(seed)) hash = Math.imul(hash ^ byte, 0x01000193) >>> 0;
  let state = hash;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), state | 1) >>> 0;
    t = (((t + (Math.imul(t ^ (t >>> 7), t | 61) >>> 0)) >>> 0) ^ t) >>> 0;
    return (t ^ (t >>> 14)) >>> 0;
  };
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = next() % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  if (out.every((x, i) => x === list[i]) && new Set(list).size > 1) out.push(out.shift()!);
  return out;
}
