// Small Korean text helpers shared by the three apps (Shared/KoreanWords.swift, Android core/KoreanWords.kt);
// they share word-cases.json.
//  - where to draw a faint dot between Korean words (display only),
//  - checking a spoken or typed Korean answer,
//  - finding a word's form in an example sentence to highlight it.

import type { Tenses } from "./models";

const HANGUL = /[ᄀ-ᇿ㄰-㆏ꥠ-꥿가-힯ힰ-퟿]/;
const isHangul = (c: string | undefined) => c !== undefined && HANGUL.test(c);

/** The spaces between two Korean words: a Hangul letter right before and right after. "먹었어요?, 뭐" has
 *  none, since punctuation already separates it. */
export function koreanWordGaps(text: string): number[] {
  const gaps: number[] = [];
  for (let i = 1; i < text.length - 1; i++) {
    if (text[i] === " " && isHangul(text[i - 1]) && isHangul(text[i + 1])) gaps.push(i);
  }
  return gaps;
}

/** Only the Korean letters (no spaces, punctuation or romanization), for comparing answers. */
export function koreanLetters(text: string): string {
  return Array.from(text).filter(isHangul).join("");
}

/** A Check Yourself answer without the explanation after it: the sentences before the first one (after the first)
 *  written in English. "어제. 오늘, 내일, 어제 and 올해 never take 에." → "어제." */
function answerOnly(answer: string): string {
  const sentences = answer.split(/(?<=[.!?])\s+/);
  const english = sentences.findIndex((s, i) => i > 0 && /[A-Za-z]/.test(s));
  return english > 0 ? sentences.slice(0, english).join(" ") : answer;
}

const withoutNotes = (text: string) => text.replace(/\([^)]*\)/g, " ").replace(/\[[^\]]*\]/g, " ");

/** The parts of a Check Yourself answer, as written (with their spaces): each part between "·", "/", ",", ";", "…"
 *  or ":" (a label: "에: 집에 있어요." is "에" and "집에 있어요."). Notes in (parentheses), pronunciations in
 *  [brackets] and an explanation after it are left out, and so is a label with no Korean ("Leave it empty:"). */
function answerParts(answer: string): string[] {
  return withoutNotes(answerOnly(answer)).split(/[·/,;…:]/).map((p) => p.trim()).filter((p) => koreanLetters(p).length > 0);
}

/** A question's Korean words (and its blank), as written. */
const koreanWordsOf = (text: string) => text.split(/\s+/).filter((w) => /_{2,}/.test(w) || koreanLetters(w).length > 0);

/** A fill-in-the-blank question ("지금 집__ 있어요."): the word that goes in the blank's place, from the answer
 *  ("에: 집에 있어요." → "집에"; "Leave it empty: 내일 서울에 갈 거예요." for 내일__ → "내일"). It's the answer's word
 *  that starts and ends like the blank's word, or the blank's letters around a short answer ("에"), or else the word
 *  in the same place when the answer has as many Korean words as the question. Null without exactly one blank. */
export function blankWord(question: string, answer: string): string | null {
  if ((question.match(/_{2,}/g) ?? []).length !== 1) return null;
  const asked = koreanWordsOf(question);
  const at = asked.findIndex((w) => /_{2,}/.test(w));
  if (at < 0) return null;
  const [before, after] = asked[at].split(/_{2,}/).map(koreanLetters);
  const parts = answerParts(answer);
  if (before || after) {
    for (const part of parts) {
      const word = part.split(/\s+/).map(koreanLetters)
        .find((w) => w.length >= before.length + after.length && w.startsWith(before) && w.endsWith(after));
      if (word) return word;
    }
    const short = parts.map(koreanLetters).find((p, i) => !/\s/.test(parts[i]) && p.length <= 3);
    if (short) return before + short + after;
  }
  for (const text of [...parts, withoutNotes(answerOnly(answer))]) {
    const answered = koreanWordsOf(text);
    if (answered.length === asked.length) return koreanLetters(answered[at]) || null;
  }
  return null;
}

/** The question with its blank filled in, word by word (Korean letters only): 지금 집__ 있어요. → 지금 집에 있어요. */
function filledQuestion(question: string, fill: string): string[] {
  return koreanWordsOf(question).map((w) => (/_{2,}/.test(w) ? fill : koreanLetters(w))).filter(Boolean);
}

/** The Korean answers a Check Yourself answer accepts: each part between "·", "/", ",", ";" or "…", a bracketed
 *  pronunciation ([씨서써요]), and all the parts together. Notes in (parentheses) don't count. */
export function acceptedAnswers(answer: string): string[] {
  const pronunciations = Array.from(answer.matchAll(/\[([^\]]*)\]/g), (m) => koreanLetters(m[1])).filter(Boolean);
  const parts = answerParts(answer).map(koreanLetters);
  const accepted = [...parts, ...pronunciations];
  if (parts.length > 1) accepted.push(parts.join(""));
  return Array.from(new Set(accepted));
}

/** Particles that can be left out when speaking (학교 안 갔어요 for 학교에 안 갔어요), longest first. 도 and 만
 *  aren't here: they change the meaning. */
const PARTICLES = ["이랑", "에서", "에게", "한테", "으로", "하고", "은", "는", "이", "가", "을", "를", "에", "의", "로", "와", "과", "랑", "께"];

/** A phrase's Korean letters with and without the particle at the end of each word but the last (the verb). The
 *  word `keep` (a fill-in-the-blank's answer) keeps its particle. */
export function particleForms(text: string, keep = ""): string[] {
  const words = text.split(/\s+/).map(koreanLetters).filter(Boolean);
  let forms = [""];
  words.forEach((word, i) => {
    const options = [word];
    const particle = i < words.length - 1 && word !== keep
      ? PARTICLES.find((p) => word.length > p.length && word.endsWith(p)) : undefined;
    if (particle) options.push(word.slice(0, -particle.length));
    forms = forms.flatMap((f) => options.map((o) => f + o));
  });
  return Array.from(new Set(forms));
}

/** Whether what was said (as the speech recogniser wrote it) is one of the accepted answers. Particles may be left
 *  out or added, as people do when speaking: 학교 안 갔어요 is right for 학교에 안 갔어요. A fill-in-the-blank
 *  `question` tests its blank, so that word must be said exactly (집이 or 집 is wrong for 집__ → 집에); the word
 *  alone ("집에") and the whole question filled in ("지금 집에 있어요") are right too. */
export function saidRight(spoken: string, answer: string, question = ""): boolean {
  const said = koreanLetters(spoken);
  if (said.length === 0) return false;
  const fill = question ? blankWord(question, answer) : null;
  if (fill !== null) {
    const filled = filledQuestion(question, fill);
    if (said === fill || said === filled.join("")) return true;
  }
  if (acceptedAnswers(answer).includes(said)) return true;
  const keep = fill ?? "";
  const saidForms = new Set(particleForms(spoken, keep));
  const phrases = [...answerParts(answer), ...(fill !== null ? [filledQuestion(question, fill).join(" ")] : [])];
  return phrases.some((phrase) => particleForms(phrase, keep).some((f) => saidForms.has(f)));
}

/** The past form typed or said for a Past Form card, ignoring spaces and punctuation. */
export function pastFormRight(given: string, past: string): boolean {
  const g = koreanLetters(given);
  return g.length > 0 && g === koreanLetters(past);
}

/** Where the word appears in an example sentence, in any of its forms (갔어요 in 어제 서울에 갔어요.), so it can be
 *  highlighted: [start, end), or null. Tries the tenses and the dictionary form, longest first, then a word that
 *  starts with the stem (맛있 → 맛있었네요). */
export function formInSentence(sentence: string, word: { hangul: string; tenses?: Tenses | null }): [number, number] | null {
  const t = word.tenses;
  const forms = [t?.past, t?.present, t?.future, word.hangul]
    .filter((f): f is string => !!f)
    .map((f, i) => ({ f, i }))
    .sort((a, b) => b.f.length - a.f.length || a.i - b.i)
    .map((x) => x.f);
  for (const f of forms) {
    const at = sentence.indexOf(f);
    if (at >= 0) return [at, at + f.length];
  }
  const stem = word.hangul.endsWith("다") ? word.hangul.slice(0, -1) : word.hangul;
  if (!stem) return null;
  let start = 0;
  while (start < sentence.length) {
    while (start < sentence.length && sentence[start] === " ") start++;
    let end = start;
    while (end < sentence.length && sentence[end] !== " ") end++;
    if (end > start && sentence.startsWith(stem, start)) {
      let last = end;
      while (last > start && !isHangul(sentence[last - 1])) last--;
      return [start, last];
    }
    start = end;
  }
  return null;
}
