// Check Yourself as multiple choice: each question offers its answer and one wrong answer, and the learner picks.
// The same rule as Shared/CheckChoices.swift and Android's core/CheckChoices.kt; the three share
// checkChoices.cases.json.

import type { CheckItem } from "./models";

export interface CheckChoice { text: string; right: boolean }

const same = (a: string, b: string) => a.trim() === b.trim();

/** The two choices for question `index`: its answer and a wrong one, which is the question's own `wrong` (Claude
 *  writes it), else the answer of the next question of the day that's different (wrapping round). Which comes first
 *  depends only on the question, so the order stays put: the wrong one first when the sum of the question's UTF-16
 *  code units is odd. Null when there's nothing wrong to offer (a day with one question and no `wrong`). */
export function checkChoices(items: CheckItem[], index: number): CheckChoice[] | null {
  const item = items[index];
  if (!item) return null;
  let wrong = item.wrong?.trim() ?? "";
  if (!wrong || same(wrong, item.answer)) {
    wrong = "";
    for (let step = 1; step < items.length; step++) {
      const other = items[(index + step) % items.length].answer;
      if (other.trim() && !same(other, item.answer)) { wrong = other.trim(); break; }
    }
  }
  if (!wrong) return null;
  let sum = 0;
  for (let i = 0; i < item.question.length; i++) sum += item.question.charCodeAt(i);
  const right: CheckChoice = { text: item.answer, right: true };
  const other: CheckChoice = { text: wrong, right: false };
  return sum % 2 === 1 ? [other, right] : [right, other];
}
