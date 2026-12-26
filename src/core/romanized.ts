// Romanized Korean typed into Translate ("gayo", "yeohaeng"): the Korean it spells, when it's a form the app knows. The
// same cases are in the iPhone/iPad app (romanized-cases.json). Japanese and Chinese can be typed as they're read, too ("toshokan", "ni hao":
// `typed` in learned.cases.json).
import { formReading, learnedCode, learnedUnspaced, looseReading } from "./learned";
import { withoutAccents } from "./learner";
import type { Word } from "./models";
import { containsHangul, romanize } from "./romanizer";
import { textLanguage } from "./text";

/** Lowercase letters only: what typed romanization is compared by. */
const key = (text: string) => text.toLowerCase().replace(/[^a-z]/g, "");
/** Looser: k/g, t/d, p/b and r/l read alike ("kamsahamnida" for 감사합니다). */
const loose = (text: string) => key(text).replace(/k/g, "g").replace(/t/g, "d").replace(/p/g, "b").replace(/r/g, "l");

const SYLLABLE = /[가-힣]/g;

/** A reading with its tones, for the Chinese words that only those tell apart: mǎi is 买, mài 卖. */
const toned = (text: string) => text.normalize("NFC").toLowerCase().replace(/[^\p{L}]/gu, "");

interface Index { exact: Map<string, string>; loose: Map<string, string>; own: Set<string> }
const indexes = new WeakMap<Word[], Index>();

/** Every form the app knows, by its romanization (each word, and its present, past and future forms; the first word
 *  wins a tie), and every word of the learner's own language in their meanings. */
function indexOf(words: Word[]): Index {
  const cached = indexes.get(words);
  if (cached) return cached;
  const index: Index = { exact: new Map(), loose: new Map(), own: new Set() };
  for (const w of words) {
    if (learnedUnspaced()) {
      for (const form of [w.hangul, w.tenses?.present, w.tenses?.past]) {
        const read = (form === w.hangul ? w.romanization : form ? formReading(form, w) : "").split(" · ").pop()!;
        if (!form || !read) continue;
        if (!index.exact.has(toned(read))) index.exact.set(toned(read), form);
        if (!index.loose.has(looseReading(read))) index.loose.set(looseReading(read), form);
      }
    } else for (const form of [w.hangul, w.tenses?.present, w.tenses?.past, w.tenses?.future]) {
      if (!form || !containsHangul(form) || /[^가-힣\s]/.test(form)) continue;
      const romanized = romanize(form);
      if (!index.exact.has(key(romanized))) index.exact.set(key(romanized), form);
      if (!index.loose.has(loose(romanized))) index.loose.set(loose(romanized), form);
    }
    // In another language the example sentences count too: many of its words sound like Korean ("mani" is hands, and 많이).
    const own = textLanguage() === "en" ? w.meanings : [...w.meanings, ...w.examples.map((e) => e.english)];
    for (const text of own) for (const part of withoutAccents(text.toLowerCase()).split(/[^a-z]+/)) if (part) index.own.add(part);
  }
  indexes.set(words, index);
  return index;
}

/** The Korean that romanized text spells: the whole text as one form the app knows ("hal geoyeyo" → 할 거예요), else
 *  each word as one ("naeil gayo" → 내일 가요); an exact match first, then a looser one. Null when it isn't romanized
 *  Korean the app knows: Hangul or other characters, a word that doesn't match, text whose every word is in the
 *  meanings of the learner's words ("to go"), or a single syllable ("son" stays English, not 손). */
export function readRomanized(text: string, words: Word[]): string | null {
  if (learnedCode() !== "ko") return learnedUnspaced() ? readUnspaced(text.trim(), words) : null;
  const trimmed = text.trim();
  if (!trimmed || containsHangul(trimmed) || !/^[A-Za-z\s'’\-.,!?]+$/.test(trimmed)) return null;
  const tokens = trimmed.split(/\s+/).map(key).filter(Boolean);
  if (!tokens.length) return null;
  const index = indexOf(words);
  if (tokens.every((t) => index.own.has(t))) return null;
  const found =
    index.exact.get(key(trimmed)) ??
    each(tokens, (t) => index.exact.get(t)) ??
    index.loose.get(loose(trimmed)) ??
    each(tokens, (t) => index.exact.get(t) ?? index.loose.get(loose(t)));
  return found && (found.match(SYLLABLE)?.length ?? 0) >= 2 ? found : null;
}

/** The same for Japanese and Chinese: "toshokan" → 図書館, "ni hao" → 你好, "xuexi zhongwen" → 学习中文. The tones and long vowels can be left
 *  out; where they're there, a word that has just those comes first. One character isn't enough ("son", "take"). */
function readUnspaced(text: string, words: Word[]): string | null {
  if (!text || !/^[\p{Script=Latin}\p{M}\s'’\-.,!?]+$/u.test(text)) return null;
  const tokens = text.split(/\s+/).filter((t) => looseReading(t));
  if (!tokens.length) return null;
  const index = indexOf(words);
  if (tokens.every((t) => index.own.has(withoutAccents(t.toLowerCase()).replace(/[^a-z]/g, "")))) return null;
  const found = index.exact.get(toned(text)) ?? index.loose.get(looseReading(text)) ?? each(tokens, (t) => index.exact.get(toned(t)) ?? index.loose.get(looseReading(t)), "");
  return found && Array.from(found).length >= 2 ? found : null;
}

/** Each word's Korean, joined with spaces; null if any word has none. */
function each(tokens: string[], find: (token: string) => string | undefined, space = " "): string | undefined {
  const forms = tokens.map(find);
  return forms.every(Boolean) ? forms.join(space) : undefined;
}

/** Whether Korean (a translator's answer) is what the text spelled in romanization: then the text was romanized
 *  Korean, not English. */
export function spellsKorean(text: string, korean: string): boolean {
  if (!containsHangul(korean) || containsHangul(text)) return false;
  const typed = loose(text);
  return typed.length > 0 && typed === loose(romanize(korean));
}

/** Edit distance between two strings. */
function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}

/** Whether Korean (a translator's answer) only sounds out the text: the translator didn't know it as English and
 *  wrote its letters in Hangul, near enough (해트고 for "haetgo", 에오젠 for "eojeneun"). Then the text was romanized
 *  Korean. */
export function soundsOut(text: string, korean: string): boolean {
  if (!containsHangul(korean) || containsHangul(text) || /[a-z]/i.test(korean)) return false;
  const typed = loose(text);
  const heard = loose(romanize(korean));
  if (!typed || !heard) return false;
  return distance(typed, heard) <= Math.max(2, Math.floor(typed.length * 0.4));
}

/** Whether text in brackets after Korean is how it sounds ("masida" after 마시다), not what it means ("to drink"). It has
 *  to be the romanization of the Korean's last words, k/g, t/d, p/b and r/l alike. A short one has to match exactly, as
 *  a short English word can look like the Korean ("many" after 많이); from 9 letters on, fewer than one in four may differ
 *  ("Paul ssi eodiyeyo" after 폴 씨 어디예요). After a numeral, which can be read two ways ("se si" after 3시), only what
 *  follows it has to match. `likely` is for a bracket with "— English" after it: then a short one may differ as well.
 *  Shared cases: noteExtras.cases.json (`isRomanization`). */
export function isRomanization(text: string, korean: string, likely = false): boolean {
  const written = loose(text);
  if (!written) return false;
  const numeral = korean.match(/[0-9] ?(?=[가-힣])[^0-9]*$/);
  if (numeral && !/[0-9]/.test(text)) {
    const rest = loose(romanize(numeral[0]));
    if (rest.length > 1 && written.endsWith(rest)) return true;
  }
  const words = romanize(korean).split(/[^A-Za-z]+/).map(loose).filter(Boolean);
  const spoken = words.join("");
  // Edit distance to the Korean's end from the start of any of its words: leaving out the words before costs nothing.
  let row = [...words.flatMap((w) => Array.from(w, (_, i) => i)), words[words.length - 1]?.length ?? 0];
  for (let i = 1; i <= written.length; i++) {
    const next = [i];
    for (let j = 1; j <= spoken.length; j++) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (written[i - 1] === spoken[j - 1] ? 0 : 1));
    }
    row = next;
  }
  const off = row[spoken.length];
  return off === 0 || ((likely || written.length >= 9) && off * 4 < written.length);
}
