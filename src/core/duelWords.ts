import duels from "./learn/duels.json";
import type { Word } from "./models";
import { builtInWord, koreanBuiltInWords } from "./wordBank";

// A duel between people who learn different languages: everyone gets the same words, each in the language they learn, and the most right
// answers win.
//
// Its words are Korean built-in ones that every other language has too, known by their Korean ("b-가다") whatever anyone in it learns.
// Someone learning Korean sees 가다, someone learning Spanish their own built-in word "ir", and each types what it means in their own
// language. The database only passes the words on, with the language each played in. learn/build.mjs (Tools/languages in the iPhone
// repo) writes the list from the finished words. The iPhone/iPad app (Shared/DuelWords.swift) and Android (core/DuelWords.kt) do the same,
// checked by the duels in learned.cases.json.

const AT = new Map(duels.languages.map((code, i) => [code, i])), SAID: Record<string, string> = duels.words;

/** How a duel's word is said in a language someone learns: 가다 is "ir" in Spanish. The Korean itself when it has no such word. */
export const saidIn = (word: Pick<Word, "hangul">, learning = "ko"): string => SAID[word.hangul]?.split("¦")[AT.get(learning) ?? -1] ?? word.hangul;

/** The words a duel is picked from: all of Korean's when everyone in it learns Korean, else the ones that every language has. Those stay the
 *  same when someone changes language before they play. */
export const duelPool = (learning: string[]): Word[] => (learning.every((code) => code === "ko") ? koreanBuiltInWords() : koreanBuiltInWords().filter((w) => w.hangul in SAID));

/** A duel's word on the card of someone who learns `learning` and speaks `speaks`: their own built-in word, with its line under it, its
 *  sentences and everything it can mean. In a duel played in a language they no longer learn, only the word and its first meanings. */
export function wordIn(word: Word, learning: string, speaks: string): Word {
  const said = saidIn(word, learning);
  if (learning === "ko" || said === word.hangul) return word;
  const own = builtInWord(`b-${learning}:${said}`);
  if (own) return { ...own, id: word.id };
  // Korean speakers know the Korean words by themselves.
  return { id: word.id, learning, hangul: said, romanization: "", meanings: speaks === "ko" ? [word.hangul] : word.meanings, ...(speaks !== "ko" && word.forms ? { forms: word.forms } : {}),
    pos: word.pos, level: word.level, tenses: null, examples: [] };
}
