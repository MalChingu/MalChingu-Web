// Small Korean text helpers shared by the three apps (Shared/KoreanWords.swift, Android core/KoreanWords.kt);
// they share word-cases.json.
//  - where to draw a faint dot between Korean words (display only),
//  - checking a spoken or typed Korean answer,
//  - finding a word's form in an example sentence to highlight it.

import { askedSpans, formReading, learnedCode, learnedRight, learnedSaid } from "./learned";
import type { Tenses, Word } from "./models";
import { romanize } from "./romanizer";

const HANGUL = /[ᄀ-ᇿ㄰-㆏ꥠ-꥿가-힯ힰ-퟿]/;
const isHangul = (c: string | undefined) => c !== undefined && HANGUL.test(c);

/** The learner's own language, for a pattern (with the u flag): one of its letters, and what is surely its writing and not
 *  a letter in a Korean sentence, two Latin letters in a row or one Chinese or Japanese character. */
export const OWN_LETTER = String.raw`[\p{Script=Latin}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]`;
export const OWN_WRITING = String.raw`(?:\p{Script=Latin}{2,}|[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}])`;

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

/** An answer without the explanation after it: the sentences before the first one (after the first)
 *  written in English (or the learner's own language). "어제. 오늘, 내일, 어제 and 올해 never take 에." → "어제." */
function answerOnly(answer: string): string {
  const sentences = answer.split(/(?<=[.!?])\s+|(?<=[。？！])\s*/);
  const english = sentences.findIndex((s, i) => i > 0 && EXPLAINS.test(s));
  return english > 0 ? sentences.slice(0, english).join(" ") : answer;
}
const EXPLAINS = new RegExp(OWN_LETTER, "u");

const withoutNotes = (text: string) => text.replace(/[(（][^)）]*[)）]/g, " ").replace(/\[[^\]]*\]/g, " ");

/** The parts of an answer, as written (with their spaces): each part between "·", "/", ",", ";", "…"
 *  or ":" (a label: "에: 집에 있어요." is "에" and "집에 있어요."). Notes in (parentheses), pronunciations in
 *  [brackets] and an explanation after it are left out, and so is a label with no Korean ("Leave it empty:"). */
function answerParts(answer: string): string[] {
  return withoutNotes(answerOnly(answer)).split(/[·/,;…:，、；：]/).map((p) => p.trim()).filter((p) => koreanLetters(p).length > 0);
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

/** The Korean answers a written answer accepts: each part between "·", "/", ",", ";" or "…", a bracketed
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

/** How Korean sounds, as plain letters: its Revised Romanization with the sound changes applied, so two spellings
 *  that sound alike compare equal (가써요 and 갔어요 are both "gasseoyo"). Without Hangul, the Latin letters typed
 *  ("Gasseo-yo" → "gasseoyo"), so an answer can be typed in English letters. */
export function soundKey(text: string): string {
  const korean = koreanLetters(text);
  return (korean ? romanize(korean) : text).toLowerCase().replace(/[^a-z]/g, "");
}

/** The fewest single-letter changes that turn `a` into `b`. */
function editDistance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    row = next;
  }
  return row[b.length];
}

/** A long answer (8 syllables or more) may be heard with a small slip: one letter of its sound in 15. A shorter
 *  one must sound exactly the same (샀어요 isn't 갔어요). */
const LONG_ANSWER = 8;
const slipsAllowed = (candidate: string) => (candidate.length >= LONG_ANSWER ? Math.floor(soundKey(candidate).length / 15) : 0);

/** Whether what was said (as the speech recogniser wrote it) or typed is one of the accepted answers. Particles may
 *  be left out or added, as people do when speaking: 학교 안 갔어요 is right for 학교에 안 갔어요. A fill-in-the-blank
 *  `question` tests its blank, so that word must be said exactly (집이 or 집 is wrong for 집__ → 집에); the word
 *  alone ("집에") and the whole question filled in ("지금 집에 있어요") are right too. Answers are compared by how
 *  they sound (가써요 for 갔어요), so an answer can also be typed in English letters (gasseoyo); a long answer without a
 *  blank may have a small slip. */
export function saidRight(spoken: string, answer: string, question = ""): boolean {
  if (learnedCode() !== "ko") return learnedSaid(spoken, answer);
  const said = koreanLetters(spoken);
  const typedLatin = said.length === 0 ? soundKey(spoken) : "";
  if (said.length === 0 && typedLatin.length === 0) return false;
  const fill = question ? blankWord(question, answer) : null;
  const filled = fill !== null ? filledQuestion(question, fill) : null;
  if (said && fill !== null && (said === fill || said === filled!.join(""))) return true;
  const accepted = acceptedAnswers(answer);
  if (said && accepted.includes(said)) return true;
  const keep = fill ?? "";
  const saidForms = said ? particleForms(spoken, keep) : [];
  const phrases = [...answerParts(answer), ...(filled ? [filled.join(" ")] : [])];
  const phraseForms = phrases.flatMap((phrase) => particleForms(phrase, keep));
  if (saidForms.some((f) => phraseForms.includes(f))) return true;
  // By sound: what was said (or typed in English letters) against every form above.
  const candidates = Array.from(new Set([...accepted, ...phraseForms, ...(fill !== null ? [fill, filled!.join("")] : [])]));
  const saidSounds = new Set(said ? saidForms.map(soundKey).concat(soundKey(said)) : [typedLatin]);
  if (candidates.some((c) => saidSounds.has(soundKey(c)))) return true;
  if (fill !== null) return false;
  const heard = said ? soundKey(said) : typedLatin;
  return candidates.some((c) => {
    const slips = slipsAllowed(c);
    return slips > 0 && editDistance(heard, soundKey(c)) <= slips;
  });
}

/** What to tell the speech recogniser to listen for on a question: each part of its answer as
 *  written, and the question with its blank filled in. */
export function expectedSpeech(question: string, answer: string): string[] {
  const fill = blankWord(question, answer);
  const filled = fill !== null ? [koreanWordsOf(question).map((w) => (/_{2,}/.test(w) ? fill : w)).join(" ")] : [];
  return Array.from(new Set([...answerParts(answer), ...filled]));
}

/** 보아서, 주어서 and 되어서 as they're usually written: 봐서, 줘서, 돼서. The full forms are right too. (오다 has only 와서.) And 거예요 for the
 *  거에요 that many write, as both sound the same. */
const asUsual = (text: string) => text.normalize("NFC").replace(/거\s*에요/g, "거예요").replace(/([가-힣])([아어았었])/g, (all, stem: string, ending: string) => {
  const code = stem.charCodeAt(0) - 0xac00, vowel = Math.floor((code % 588) / 28), a = "아았".includes(ending);
  // ㅗ, ㅜ and ㅚ without a final consonant, after a consonant: ㅘ, ㅝ and ㅙ.
  const one = code % 28 || Math.floor(code / 588) === 11 ? undefined : a ? { 8: 9 }[vowel] : { 13: 14, 11: 10 }[vowel];
  return one ? String.fromCharCode(0xac00 + Math.floor(code / 588) * 588 + one * 28 + ("았었".includes(ending) ? 20 : 0)) : all;
});

/** The form typed or said for a card that asks for one (core/drills.ts), ignoring spaces and punctuation. One that sounds the same
 *  (가써요 for 갔어요) is right, and so are its full form (보았어요 for 봤어요) and its romanization typed in English letters (gasseoyo). `word`
 *  is the card's, for how a form in another language is read (core/learned.ts), when the guide doesn't say (`reading`). */
export function formRight(given: string, form: string, word?: Pick<Word, "hangul" | "romanization" | "learning">, reading?: string): boolean {
  if (learnedCode() !== "ko") return learnedRight(given, form, reading ?? (word ? formReading(form, word) : ""));
  const g = soundKey(given);
  return g.length > 0 && koreanLetters(form).length > 0
    && (koreanLetters(given) === koreanLetters(form) || g === soundKey(form) || koreanLetters(asUsual(given)) === koreanLetters(asUsual(form)));
}

/** Where a card's word is in an example sentence, to highlight it: one stretch in Korean, in other languages maybe more ("take" and "off").
 *  `asked` says which words it is in a built-in sentence of those (Example.asked). */
export function wordInSentence(sentence: string, word: Pick<Word, "hangul"> & Partial<Pick<Word, "tenses">>, asked?: number[]): [number, number][] {
  if (learnedCode() !== "ko") return askedSpans(sentence, word, asked);
  const range = formInSentence(sentence, word);
  return range ? [range] : [];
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
