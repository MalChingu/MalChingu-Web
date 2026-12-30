// One hint per flashcard (Shared/FlashcardHint.swift and Android core/FlashcardHint.kt do the same).
// Like the word-of-the-day quiz, the hint is one of the word's example sentences, preferring one that uses the form
// on the card. A guide's card that asks for a form (core/drills.ts) would be given away by an example: its hint is how that form starts. With
// -고 (and) that's always the word itself, so it has none. A word with no examples gets the first letter of its meaning.

import { drillForm, type Drill } from "./drills";
import { learnedCode, learnedUnspaced } from "./learned";
import type { Example, Word } from "./models";
import { unspaced } from "./text";

export type FlashcardHint = { kind: "example"; example: Example } | { kind: "start"; text: string };

/** How a form starts: 갔어요 → 갔, went → w, "ho mangiato" → "ho m", 行きました → 行き (the part it shares with 行く says nothing). */
function startOf(form: string, word: string): string {
  const letters = Array.from(form);
  if (learnedCode() === "ko") return letters[0];
  if (learnedUnspaced()) {
    const other = Array.from(word);
    let same = 0;
    while (same < letters.length - 1 && letters[same] === other[same]) same++;
    return letters.slice(0, same + 1).join("");
  }
  return form.slice(0, form.lastIndexOf(" ") + 2);
}

/** The hint for a card showing `shown` (the dictionary, past or present form); `drill` when it asks for a form instead. Null when there's
 *  nothing to hint with. */
export function flashcardHint(word: Pick<Word, "hangul" | "meanings" | "examples" | "tenses">, shown: string, drill?: Drill | null): FlashcardHint | null {
  if (drill) {
    const form = drill === "and" ? null : drillForm(word, drill);
    return form ? { kind: "start", text: startOf(form, word.hangul) } : null;
  }
  const example = word.examples.find((e) => e.korean.includes(shown)) ?? word.examples[0];
  if (example) return { kind: "example", example };
  const meaning = (word.meanings[0] ?? "").replace(/^to\s+/i, "").trim();
  // One character can be the whole answer in Chinese and Japanese.
  return meaning.length > (unspaced() ? 1 : 0) ? { kind: "start", text: meaning[0] } : null;
}
