// Check Yourself as multiple choice: each question offers its answer and its wrong answer (`wrong`, which Claude writes
// with the question), and the learner picks. The same rule as Shared/CheckChoices.swift and Android's
// core/CheckChoices.kt; the three share checkChoices.cases.json.

import type { CheckItem } from "./models";

export interface CheckChoice { text: string; right: boolean }

const SYLLABLE = /[가-힣]/;
const LATIN = /[A-Za-z]{2,}/;

/** A question that asks for a translation ("Translate: …", "How do you say …"): its choices keep their romanization. */
export function asksForTranslation(question: string): boolean {
  return /^\s*(translate|how do you say)\b/i.test(question);
}

/** What a choice shows: just the answer. A translation keeps its romanization; anything written as a definition
 *  ("헬스 + 장 = gym") stays as written. Otherwise an explanation goes, sentence by sentence ("친구랑. No batchim, so
 *  랑." → "친구랑."), after a label ("에서: eating happens there." → "에서"; "Leave it empty: 어제 …" → "어제 …") or
 *  after a comma ("추웠어요, ㅂ irregular" → "추웠어요"), and so do notes in brackets with English letters
 *  ("(mannasseoyo)", "(no 받침 → 는)"). A pronunciation in [brackets] stays. An answer with no Korean left (an English
 *  answer) stays as written. */
export function checkChoiceText(question: string, text: string): string {
  const whole = text.trim();
  if (asksForTranslation(question) || whole.includes("=")) return whole;
  // Sentences after the first that are in English.
  const sentences = whole.split(/(?<=[.!?])\s+/);
  const english = sentences.findIndex((s, i) => i > 0 && LATIN.test(s.replace(/\[[^\]]*\]/g, "")));
  let t = english > 0 ? sentences.slice(0, english).join(" ") : whole;
  t = t.replace(/\s*[(（][^()（）]*[A-Za-z][^()（）]*[)）]/g, "");
  const label = t.match(/^([^:]*):\s*(.+)$/);
  if (label) {
    const [before, after] = [label[1], label[2]];
    if (SYLLABLE.test(before) && !SYLLABLE.test(after)) t = before;
    else if (!SYLLABLE.test(before) && SYLLABLE.test(after)) t = after;
  }
  // English after the Korean: cut at the comma, semicolon or colon before it, keeping pronunciations after it.
  const outside = t.replace(/\[[^\]]*\]/g, (m) => " ".repeat(m.length));
  const at = outside.search(LATIN);
  if (at >= 0) {
    const cut = Math.max(outside.lastIndexOf(",", at), outside.lastIndexOf(";", at), outside.lastIndexOf(":", at));
    const end = cut >= 0 ? cut : at;
    const kept = t.slice(at).match(/\[[^\]]*\]/g) ?? [];
    t = [t.slice(0, end), ...kept].join(" ");
  }
  t = t.replace(/\s+/g, " ").replace(/[\s,;:=—–-]+$/, "").trim();
  return SYLLABLE.test(t) ? t : whole;
}

/** The two choices for question `index`: its answer and its `wrong`, as `checkChoiceText` shows them. Which comes
 *  first depends only on the question, so the order stays put: the wrong one first when the sum of the question's
 *  UTF-16 code units is odd. Null when the question has no wrong answer (guides from before there were any), or
 *  it shows the same as the answer; that question keeps Tap to Show Answer. */
export function checkChoices(items: CheckItem[], index: number): CheckChoice[] | null {
  const item = items[index];
  if (!item?.wrong?.trim()) return null;
  const answer = checkChoiceText(item.question, item.answer);
  const wrong = checkChoiceText(item.question, item.wrong);
  if (!answer || !wrong || answer === wrong) return null;
  let sum = 0;
  for (let i = 0; i < item.question.length; i++) sum += item.question.charCodeAt(i);
  const right: CheckChoice = { text: answer, right: true };
  const other: CheckChoice = { text: wrong, right: false };
  return sum % 2 === 1 ? [other, right] : [right, other];
}
