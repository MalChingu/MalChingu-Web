// Which of a word's meanings a sentence means, told by the sentence's translation: 차 is "car" and "tea", and in "차를 마실 거예요"
// (I will drink tea.) it's tea. For the small meanings under a hint, in the learner's own language.
// The same rules as Shared/MeaningIn.swift and Android's core/MeaningIn.kt; the three share meaningIn.cases.json.

import { englishForms } from "./englishForms";
import type { Word } from "./models";
import { textLanguage, unspaced } from "./text";

const SMALL = new Set("to be a an the of in on at for not someone something one's essere un una il la lo di a da per non ser estar el los las de en con no".split(" "));
const plain = (text: string) => text.toLowerCase().replace(/[(（][^)）]*[)）]/g, " ").trim();
const lettersOf = (text: string) => plain(text).match(/[\p{L}\p{M}]+/gu) ?? [];

/** Tells whether a meaning is in a translation, in any of its forms: "to eat" is in "I ate breakfast". */
function reader(translation: string): (meaning: string) => boolean {
  if (unspaced()) {
    // A verb or an adjective without its ending: 食べる is in 朝ごはんを食べました.
    return (meaning) => {
      const word = plain(meaning), stem = /[るうくすつぬぶむぐいだ]$/.test(word) ? /^.*\p{Script=Han}/u.exec(word)?.[0] ?? (word.length > 2 ? word.slice(0, -1) : word) : word;
      return stem.length > 0 && translation.includes(stem);
    };
  }
  const said = lettersOf(translation), told = ` ${said.join(" ")} `, english = textLanguage() === "en";
  // A word of three letters has to be there itself or with one more (car, cars); a longer one may go on (hair, haircut), end differently
  // (study, studied) or, in English, come last (night, tonight).
  const there = (w: string) => said.some((s) => (w.length < 4 ? s === w || (s.startsWith(w) && s.length === w.length + 1)
    : s.startsWith(w) || (w.length > 4 && english && s.endsWith(w)) || (s.startsWith(w.slice(0, w.length - (w.length > 6 ? 2 : 1))) && s.length <= w.length + (w.length > 4 ? 3 : 0))));
  return (meaning) => {
    if (english && meaning.startsWith("to ")) {
      const forms = englishForms(meaning, "verb");
      if ([...forms.past, ...forms.present].some((f) => told.includes(` ${f} `))) return true;
    }
    const wanted = lettersOf(meaning).filter((w) => !SMALL.has(w));
    return wanted.length > 0 && wanted.every(there);
  };
}
export const meaningIn = (meaning: string, translation: string): boolean => reader(translation)(meaning);

/** Words whose meanings have nothing to do with each other: when the translation has none of them, both show. */
const APART = new Set("눈 차 달 밤 다리 아침 저녁 머리 사과 해".split(" "));

/** The words with the meaning the translation uses first, and those that have one before others that are written the same (살 거예요 is
 *  "to live" and "to buy"). */
export function meantIn(words: Word[], translation: string | null | undefined): Word[] {
  if (!translation) return words;
  const isThere = reader(translation), there: Word[] = [], others: Word[] = [];
  for (const given of words) {
    // "ten / fever": two words written the same.
    const word = given.meanings[0]?.includes(" / ") && given.id.startsWith("h-") ? { ...given, meanings: [onlyMeant(given.meanings[0], translation)] } : given;
    let i = word.meanings.findIndex(isThere);
    // 朝ごはん has 朝 in it: the longer one is meant.
    if (i >= 0 && unspaced()) i = Math.max(i, word.meanings.findIndex((m, j) => j > i && m.includes(word.meanings[i]) && isThere(m)));
    if (i < 0) others.push(APART.has(word.hangul) && word.meanings.length > 1 ? { ...word, meanings: [word.meanings.slice(0, 2).join(" / ")] } : word);
    else there.push(i === 0 ? word : { ...word, meanings: [word.meanings[i], ...word.meanings.filter((_, j) => j !== i)] });
  }
  return [...there, ...others];
}

/** "so / like that" is "so" in "The teacher said so." Both when the translation doesn't tell. */
export function onlyMeant(meaning: string, translation: string | null | undefined): string {
  const parts = meaning.split(" / ");
  const there = translation && parts.length > 1 ? parts.filter(reader(translation)) : [];
  return there.length === 1 ? there[0] : meaning;
}
