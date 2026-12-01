// Romanized Korean typed into Translate ("gayo", "yeohaeng"): the Korean it spells, when it's a form the app knows. The
// same cases are in the iPhone/iPad/Mac app (romanized-cases.json).
import type { Word } from "./models";
import { containsHangul, romanize } from "./romanizer";

/** Lowercase letters only: what typed romanization is compared by. */
const key = (text: string) => text.toLowerCase().replace(/[^a-z]/g, "");
/** Looser: k/g, t/d, p/b and r/l read alike ("kamsahamnida" for 감사합니다). */
const loose = (text: string) => key(text).replace(/k/g, "g").replace(/t/g, "d").replace(/p/g, "b").replace(/r/g, "l");

const SYLLABLE = /[가-힣]/g;

interface Index { exact: Map<string, string>; loose: Map<string, string>; english: Set<string> }
const indexes = new WeakMap<Word[], Index>();

/** Every form the app knows, by its romanization (each word, and its present, past and future forms; the first word
 *  wins a tie), and every English word in their meanings. */
function indexOf(words: Word[]): Index {
  const cached = indexes.get(words);
  if (cached) return cached;
  const index: Index = { exact: new Map(), loose: new Map(), english: new Set() };
  for (const w of words) {
    for (const form of [w.hangul, w.tenses?.present, w.tenses?.past, w.tenses?.future]) {
      if (!form || !containsHangul(form) || /[^가-힣\s]/.test(form)) continue;
      const romanized = romanize(form);
      if (!index.exact.has(key(romanized))) index.exact.set(key(romanized), form);
      if (!index.loose.has(loose(romanized))) index.loose.set(loose(romanized), form);
    }
    for (const meaning of w.meanings) for (const part of meaning.toLowerCase().split(/[^a-z]+/)) if (part) index.english.add(part);
  }
  indexes.set(words, index);
  return index;
}

/** The Korean that romanized text spells: the whole text as one form the app knows ("hal geoyeyo" → 할 거예요), else
 *  each word as one ("naeil gayo" → 내일 가요); an exact match first, then a looser one. Null when it isn't romanized
 *  Korean the app knows: Hangul or other characters, a word that doesn't match, text whose every word is English in
 *  the learner's words ("to go"), or a single syllable ("son" stays English, not 손). */
export function readRomanized(text: string, words: Word[]): string | null {
  const trimmed = text.trim();
  if (!trimmed || containsHangul(trimmed) || !/^[A-Za-z\s'’\-.,!?]+$/.test(trimmed)) return null;
  const tokens = trimmed.split(/\s+/).map(key).filter(Boolean);
  if (!tokens.length) return null;
  const index = indexOf(words);
  if (tokens.every((t) => index.english.has(t))) return null;
  const found =
    index.exact.get(key(trimmed)) ??
    each(tokens, (t) => index.exact.get(t)) ??
    index.loose.get(loose(trimmed)) ??
    each(tokens, (t) => index.exact.get(t) ?? index.loose.get(loose(t)));
  return found && (found.match(SYLLABLE)?.length ?? 0) >= 2 ? found : null;
}

/** Each word's Korean, joined with spaces; null if any word has none. */
function each(tokens: string[], find: (token: string) => string | undefined): string | undefined {
  const forms = tokens.map(find);
  return forms.every(Boolean) ? forms.join(" ") : undefined;
}

/** Whether Korean (a translator's answer) is what the text spelled in romanization: then the text was romanized
 *  Korean, not English. */
export function spellsKorean(text: string, korean: string): boolean {
  if (!containsHangul(korean) || containsHangul(text)) return false;
  const typed = loose(text);
  return typed.length > 0 && typed === loose(romanize(korean));
}
