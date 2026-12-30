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

import { unmarked } from "./guideOverview";
import { OWN_LETTER } from "./koreanWords";
import { learnedCode, learnedSaid, learnedUnspaced, piecesOf } from "./learned";
import { cellParts, withoutRomanizationText } from "./noteMarkup";
import { shownReading } from "./readings";

export type PracticeMode = "choice" | "tiles" | "speak" | "reveal" | "free";
export const PRACTICE_MODES: PracticeMode[] = ["choice", "tiles", "speak", "reveal", "free"];
export interface PracticeItem {
  prompt: string;
  /** One of PracticeMode; older guides have "type" (now shown as speak). */
  mode?: string;
  hint?: string;
  /** Why the answer is right, in the learner's language: shown after a wrong one (core/practiceWhy.ts). */
  why?: string;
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

/** An item without the notes' marks, which Claude now and then writes here too ("**hablé**"). */
export function plainItem(item: PracticeItem): PracticeItem {
  const texts = (value: unknown) => (typeof value === "string" ? unmarked(value) : Array.isArray(value) ? value.map((v) => (typeof v === "string" ? unmarked(v) : v)) : value);
  return Object.fromEntries(Object.entries(item).map(([key, value]) => [key, texts(value)])) as unknown as PracticeItem;
}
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

const TRAILING = /[.?!,~…。？！，、～]+$/u;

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

/** Who did it, as a word of its own. People leave it out when it's clear: "(우리) 술 많이 마시고 이야기했어요" for "We drank a lot and talked".
 *  Chinese and English need it. */
const WHO: Partial<Record<string, Set<string>>> = Object.fromEntries(Object.entries({
  ko: "저 저는 전 제가 나 나는 난 내가 우리 우리는 우린 우리가 저희 저희는 저희가 너 너는 넌 네가 니가 당신은 그는 그가 그녀는 그녀가 그들은 그들이",
  ja: "私 私は 私が 僕 僕は 僕が 俺 俺は 俺が 私たち 私たちは 私たちが 僕たち 僕たちは 僕たちが あなたは 彼 彼は 彼が 彼女 彼女は 彼女が 彼らは",
  es: "yo tú él ella usted nosotros nosotras ustedes ellos ellas", it: "io tu lui lei noi voi",
}).map(([code, words]) => [code, new Set(words.split(" "))]));
const saysWho = (word: string) => !!WHO[learnedCode()]?.has(word.toLowerCase());
/** "with her" needs its "her". */
const PREPOSITIONS = new Set("a con para de por en sin sobre entre hasta hacia per di da in su tra fra senza".split(" "));
/** A bare 우리 or 저희 is also "our", which the prompt says then: "우리 집에 가요". */
const OUR = /\b(?:our|my|nostr[oaie]|mi[oae]|miei|nuestr[oa]s?|mis?)\b|我们的|我们家|我的|我家|私たちの|うちの|私の|我が/i;

/** Which of an answer's words it's right without. None when the item is about that word: a trap is another one of them (저는 or 제가). */
function canGo(item: PracticeItem, words: string[]): boolean[] {
  if ((item.distractors ?? []).some((d) => saysWho(d.trim()))) return words.map(() => false);
  return words.map((word, i) => {
    // Japanese pieces can have the particle as one of its own.
    if (learnedUnspaced() && /^[はが]$/.test(word)) return i > 0 && saysWho(words[i - 1]);
    if (!saysWho(word) || PREPOSITIONS.has(words[i - 1]?.toLowerCase())) return false;
    return !/^(?:우리|저희)$/.test(word) || !OUR.test(item.prompt);
  });
}

/** Whether a spoken answer is right: any of the recogniser's guesses matches any accepted answer once both are
 *  normalized, also when only one of the two says who did it. Null when nothing was heard. */
export function checkSpoken(item: PracticeItem, heard: string[]): boolean | null {
  if (learnedCode() !== "ko") {
    const said = heard.filter((h) => /[\p{L}\p{N}]/u.test(h));
    // (Spanish and Italian: learnedSaid does without it.)
    const bare = (text: string) => (learnedCode() === "ja" ? text.replace(/^(?:私|僕|俺|私たち|僕たち|あなた|彼|彼女|彼ら)[はが]、?/, "") : text);
    return said.length ? said.some((h) => spokenAnswers(item).some((a) => learnedSaid(h, a) || ((h === bare(h)) !== (a === bare(a)) && learnedSaid(bare(h), bare(a))))) : null;
  }
  const said = heard.filter((h) => normalizeAnswer(h).length > 0);
  if (said.length === 0) return null;
  const bare = (text: string) => text.split(/\s+/).filter((w) => !saysWho(w.replace(TRAILING, ""))).join(" ");
  return said.some((h) => spokenAnswers(item).some((a) => {
    if (!normalizeAnswer(a)) return false;
    if (normalizeAnswer(h) === normalizeAnswer(a)) return true;
    const [one, other] = [bare(h), bare(a)];
    return (one === h) !== (other === a) && normalizeAnswer(one).length > 0 && normalizeAnswer(one) === normalizeAnswer(other);
  }));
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
  return romanization ? { text, romanization: (parts.romanization && shownReading(text, parts.romanization)) || null } : { text: withoutRomanizationText(text), romanization: null };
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

/** Whether tiles were placed in the right order: exactly the answer's pieces, or those without who did it. Trap tiles left over
 *  don't matter; one placed makes it wrong. */
export function checkTiles(item: PracticeItem, placed: string[]): boolean {
  const tiles = answerTiles(item), spare = canGo(item, tiles);
  let n = 0;
  for (const [i, tile] of tiles.entries()) if (tile === placed[n]) n++; else if (!spare[i]) return false;
  return n > 0 && n === placed.length;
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
