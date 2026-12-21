// A guide day's Practice: sections of exercises with an answer key, written by Claude through the connector.
// The same rules as Shared/Practice.swift and Android's core/Practice.kt; the three share practice.cases.json.
//
// Each item has a mode:
// - "type": the learner types an answer, checked against `answers` by `checkPractice`.
// - "reveal": they tap to see the answer and mark Got it / Missed.
// - "free": open writing, checked in Translate. Not scored.
// A section's score ("X / Y correct") counts the type and reveal items whose latest attempt was right.

export type PracticeMode = "type" | "reveal" | "free";
export interface PracticeItem { prompt: string; answers: string[]; hint?: string; mode: PracticeMode }
export interface PracticeSection { title: string; instructions?: string; items: PracticeItem[] }
/** The latest attempt at an item: what was typed (empty for reveal), and whether it was right (null for free). */
export interface PracticeAttempt { answer: string; correct: boolean | null; tries: number }

/** An item's mode: none is a typed item (the connector's default); an unknown one (from a newer connector) is shown
 *  as a reveal item. */
export function practiceMode(item: Pick<PracticeItem, "mode">): PracticeMode {
  const mode = item.mode as string | undefined;
  return mode === undefined || mode === null ? "type" : mode === "type" || mode === "reveal" || mode === "free" ? mode : "reveal";
}

/** An item's key in saved attempts: section and item, counted from 1 ("2.5" is section 2's fifth item). */
export function practiceKey(section: number, item: number): string {
  return `${section + 1}.${item + 1}`;
}

/** An answer as it's compared: one Unicode form (NFC), "(romanization)" in brackets dropped, lower case, spaces
 *  collapsed and trimmed, trailing punctuation (. ? ! , ~ … and their full-width forms) dropped. */
export function normalizeAnswer(text: string): string {
  return text
    .normalize("NFC")
    .replace(/\s*[(（][^()（）가-힣]*[A-Za-z][^()（）가-힣]*[)）]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[\s.?!,~…。？！，．、]+$/, "");
}

/** Whether a typed answer is right: it matches one of the item's answers once both are normalized. Null when the
 *  item isn't typed (reveal, free) or nothing was typed. */
export function checkPractice(item: PracticeItem, given: string): boolean | null {
  if (practiceMode(item) !== "type") return null;
  const typed = normalizeAnswer(given);
  if (!typed) return null;
  return item.answers.some((a) => normalizeAnswer(a) === typed);
}

/** A section's score: how many of its type and reveal items were right at their latest attempt, out of how many
 *  such items it has. `section` is the section's index; attempts are keyed by `practiceKey`. */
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
