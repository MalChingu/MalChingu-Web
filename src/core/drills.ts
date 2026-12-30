// What a guide day's Vocabulary can be practised for: what the words mean, or one of their forms. The past form is always there. The future,
// and in Korean -서 (so) and -고 (and), come once the guide has taught them, on that day and every one after it. The same rules as
// Shared/Drills.swift and Android's core/Drills.kt; the three share drills.cases.json.

import { learnedCode } from "./learned";
import type { Word } from "./models";

/** Which form a card asks for: 갔어요, 갈 거예요, 가서 or 가고 for 가다. */
export type Drill = "past" | "future" | "so" | "and";
/** What a round asks for: what the word on the card means, or one of its forms. */
export type PracticeMode = "meaning" | Drill;
const LATER: Drill[] = ["future", "so", "and"];

/** The form of a word that a card asks for; null when it has none, like the past of a noun. */
export function drillForm(word: Pick<Word, "hangul" | "tenses">, drill: Drill): string | null {
  const { hangul, tenses } = word;
  if (drill === "past" || drill === "future") return tenses?.[drill] || null;
  if (learnedCode() !== "ko" || !tenses || !hangul.endsWith("다")) return null;
  if (drill === "and") return `${hangul.slice(0, -1)}고`;
  // As the present form, with -서 for its -요: 가요 → 가서, 추워요 → 추워서. 계시다 (계세요) is 계셔서, and 아니다 (아니에요) goes its own way.
  if (/세요$/.test(tenses.present) && hangul.endsWith("시다")) return `${hangul.slice(0, -2)}셔서`;
  return /요$/.test(tenses.present) && !/[에예]요$/.test(tenses.present) ? `${tenses.present.slice(0, -1)}서` : null;
}

/** How the notes write an ending they teach. 가서 or 가고 in a sentence isn't that yet: 만나서 반가워요 comes on the first day. */
const TAUGHT: Record<string, RegExp> = {
  future: /(?<![가-힣])(?:[(（]으[)）]|으)?[ㄹ을](?:\s*\/\s*[ㄹ을])?\s*거[예에]요/,
  so: /[-~～]\s*(?:[(（]?[아어여](?:\s*\/\s*[아어여])*[)）]?)?서(?![가-힣])|[아어]서\s*[/·,]\s*[아어]서|해서\s*[/·,]\s*[아어]서/,
  // -고 싶어요 (want to) and -고 있어요 (is doing) say something else.
  and: /[-~～]\s*고(?![가-힣])(?!\s*(?:싶|있|나서|말|계))/,
};
const FUTURE_TITLE = /^#+ .*(?:\bfutur|将来|未来|미래)/im;

/** The forms that a guide has taught, by the notes and exercises of its days up to one of them, for the ones after the past form. In a language
 *  other than Korean it's the future, once its name is in a heading or one of the words is written in it. */
export function taughtDrills(texts: string[], words: Pick<Word, "hangul" | "tenses">[]): Drill[] {
  const all = texts.join("\n"), korean = learnedCode() === "ko";
  const taught = (drill: Drill) => (drill === "future" && FUTURE_TITLE.test(all))
    || (korean ? TAUGHT[drill].test(all) : drill === "future" && words.some((w) => w.tenses?.future && all.toLowerCase().includes(w.tenses.future.toLowerCase())));
  return LATER.filter((drill) => taught(drill) && words.some((w) => drillForm(w, drill)));
}
