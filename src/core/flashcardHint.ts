// One hint per flashcard (Shared/FlashcardHint.swift and Android core/FlashcardHint.kt do the same).
// Like the word-of-the-day quiz, the hint is one of the word's example sentences, preferring one that uses the form
// on the card. The guide's Past Form drill asks for Korean, so an example would give it away: its hint is the past
// form's first syllable. A word with no examples gets the first letter of its meaning.

import { learnedCode, learnedUnspaced } from "./learned";
import type { Example, Word } from "./models";
import { unspaced } from "./text";

export type FlashcardHint = { kind: "example"; example: Example } | { kind: "start"; text: string };

/** How a past form starts: 갔어요 → 갔, went → w, "ho mangiato" → "ho m", 行きました → 行き (the part it shares with 行く says nothing). */
function pastStart(past: string, word: string): string {
  const letters = Array.from(past);
  if (learnedCode() === "ko") return letters[0];
  if (learnedUnspaced()) {
    const other = Array.from(word);
    let same = 0;
    while (same < letters.length - 1 && letters[same] === other[same]) same++;
    return letters.slice(0, same + 1).join("");
  }
  return past.slice(0, past.lastIndexOf(" ") + 2);
}

/** The hint for a card showing `shown` (the dictionary, past or present form); `pastDrill` for the guide's Past
 *  Form drill. Null when there's nothing to hint with. */
export function flashcardHint(word: Pick<Word, "hangul" | "meanings" | "examples" | "tenses">, shown: string, pastDrill = false): FlashcardHint | null {
  if (pastDrill) {
    const past = word.tenses?.past ?? "";
    return past ? { kind: "start", text: pastStart(past, word.hangul) } : null;
  }
  const example = word.examples.find((e) => e.korean.includes(shown)) ?? word.examples[0];
  if (example) return { kind: "example", example };
  const meaning = (word.meanings[0] ?? "").replace(/^to\s+/i, "").trim();
  // One character can be the whole answer in Chinese and Japanese.
  return meaning.length > (unspaced() ? 1 : 0) ? { kind: "start", text: meaning[0] } : null;
}
