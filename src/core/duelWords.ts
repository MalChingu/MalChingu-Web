import list from "./duelWords.json";
import type { PartOfSpeech, Word } from "./models";
import type { WordText } from "./wordBank";

// A duel between people who learn different languages: everyone gets the same words, each in the language they learn, and the most right
// answers win.
//
// Its words are built-in ones, known by their Korean ("b-가다"), whatever anyone in it learns. Someone learning Korean sees 가다, someone
// learning Spanish "ir", its Spanish in languages/es.words.json. Each types what it means in their own language. The database only passes
// the words on, with the language each played in. The iPhone/iPad app (Shared/DuelWords.swift) and Android (core/DuelWords.kt) do the
// same, checked by the same duelWords.cases.json.

const CLEAR = new Set<string>(list);

/** The words a duel is picked from: all the built-in ones when everyone in it learns the same language, else the ones that say one clear
 *  thing in every language, and aren't written the same in two (Tools/languages/duel-words.mjs in the iPhone repo lists them). */
export const duelPool = (words: Word[], learning: string[]): Word[] => (new Set(learning).size < 2 ? words : words.filter((w) => CLEAR.has(w.hangul)));

/** How a word is said in the language someone learns: its first meaning there, an English adjective's without "to be" ("heavy"). */
export const saidIn = (text: Pick<WordText, "meanings">, pos: PartOfSpeech): string =>
  (pos === "adjective" && text.meanings.find((m) => !/^to be /.test(m))) || text.meanings[0];

/** A built-in word on the card of someone who learns `learning` and speaks `speaks`. `texts` has the built-in words in the language they
 *  learn, by their Korean. What's right are its meanings in their own language, and those of every built-in word that's said the same
 *  way: "banco" is a bank and a bench. */
export function wordIn(word: Word, learning: string, speaks: string, texts: Record<string, WordText>, all: Word[]): Word {
  const text = texts[word.hangul];
  if (learning === "ko" || !text) return word;
  const said = saidIn(text, word.pos);
  const same = [word, ...all.filter((w) => w.id !== word.id && texts[w.hangul] && saidIn(texts[w.hangul], w.pos) === said)];
  // Korean speakers know the built-in words by themselves.
  const meanings = same.flatMap((w) => (speaks === "ko" ? [w.hangul] : w.meanings)), others = speaks === "ko" ? [] : same.flatMap((w) => w.forms?.dictionary ?? []);
  return {
    id: word.id, learning, hangul: said, romanization: "", meanings: [...new Set(meanings)], ...(others.length ? { forms: { dictionary: [...new Set(others)] } } : {}),
    pos: word.pos, level: word.level, tenses: null,
    examples: word.examples.flatMap((e, i) => (text.examples[i] ? [{ korean: text.examples[i], romanization: "", english: speaks === "ko" ? e.korean : e.english }] : [])),
  };
}
