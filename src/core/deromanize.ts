// Romanized Korean → Hangul ("haetgo" → 했고, "eojeneun" → 어제는): the Hangul spellings whose Revised Romanization is
// what was typed, most likely first. Translate uses it when the browser's translator only spelled romanized Korean
// out in Hangul (해트고). The same cases are in the iPhone/iPad app (deromanize-cases.json).
import hintWords from "./hintWords.json";
import type { Word } from "./models";
import { romanize } from "./romanizer";

const INITIALS = Array.from("ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ");
const VOWELS = ["a", "ae", "ya", "yae", "eo", "e", "yeo", "ye", "o", "wa", "wae", "oe",
  "yo", "u", "wo", "we", "wi", "yu", "eu", "ui", "i"];
const FINALS = ["", "ㄱ", "ㄲ", "ㄳ", "ㄴ", "ㄵ", "ㄶ", "ㄷ", "ㄹ", "ㄺ", "ㄻ", "ㄼ", "ㄽ", "ㄾ",
  "ㄿ", "ㅀ", "ㅁ", "ㅂ", "ㅄ", "ㅅ", "ㅆ", "ㅇ", "ㅈ", "ㅊ", "ㅋ", "ㅌ", "ㅍ", "ㅎ"];

/** The consonants a written onset can stand for (after sound changes: 좋고 → joko, 신라 → silla). */
const ONSETS: [string, string[]][] = [
  ["kk", ["ㄲ"]], ["tt", ["ㄸ"]], ["pp", ["ㅃ"]], ["ss", ["ㅆ"]], ["jj", ["ㅉ"]], ["ch", ["ㅊ", "ㅈ"]],
  ["g", ["ㄱ"]], ["n", ["ㄴ", "ㄹ"]], ["d", ["ㄷ"]], ["r", ["ㄹ"]], ["l", ["ㄹ", "ㄴ"]], ["m", ["ㅁ"]], ["b", ["ㅂ"]],
  ["s", ["ㅅ"]], ["j", ["ㅈ"]], ["k", ["ㅋ", "ㄱ"]], ["t", ["ㅌ", "ㄷ"]], ["p", ["ㅍ", "ㅂ"]], ["h", ["ㅎ"]],
];
/** The final consonants a written coda can stand for (했고 → haetgo, 합니다 → hamnida, 국물 → gungmul). */
const CODAS: [string, string[]][] = [
  ["ng", ["ㅇ", "ㄱ"]], ["k", ["ㄱ", "ㄲ", "ㅋ"]], ["n", ["ㄴ", "ㄷ", "ㅅ", "ㅆ", "ㅈ", "ㅊ", "ㅌ", "ㅎ"]],
  ["t", ["ㅆ", "ㅅ", "ㄷ", "ㅈ", "ㅊ", "ㅌ", "ㅎ"]], ["l", ["ㄹ", "ㄴ"]], ["m", ["ㅁ", "ㅂ"]], ["p", ["ㅂ", "ㅍ"]],
];
/** A consonant that, written as the next syllable's onset, may be this syllable's final carried over (음악 → eumak). */
const CARRIED: Record<string, string[]> = {
  g: ["ㄱ"], kk: ["ㄲ"], n: ["ㄴ"], d: ["ㄷ"], r: ["ㄹ"], m: ["ㅁ"], b: ["ㅂ"], s: ["ㅅ"], ss: ["ㅆ"],
  j: ["ㅈ", "ㄷ"], ch: ["ㅊ", "ㅌ"], k: ["ㅋ"], t: ["ㅌ"], p: ["ㅍ"],
};

const VOWEL_SET = [...VOWELS].sort((a, b) => b.length - a.length);
const LIMIT = 4000;

interface Piece { initial: string; vowel: number; final: string }

const compose = (s: Piece) =>
  String.fromCharCode(0xac00 + INITIALS.indexOf(s.initial) * 588 + s.vowel * 28 + FINALS.indexOf(s.final));

const startsWithVowel = (text: string, at: number) => VOWEL_SET.some((v) => text.startsWith(v, at));

/** Every Hangul spelling (up to a limit) whose letters read as `token`, before checking it romanizes back. */
function spellings(token: string): string[] {
  const out: string[] = [];
  const pieces: Piece[] = [];
  const walk = (at: number) => {
    if (out.length >= LIMIT) return;
    if (at === token.length) { if (pieces.length) out.push(pieces.map(compose).join("")); return; }
    const prev = pieces[pieces.length - 1];
    // The onset: written, or none (only at the start or straight after a vowel, or after ㅇ: 고양이 → goyangi).
    const onsets: [string, string[]][] = [...ONSETS.filter(([r]) => token.startsWith(r, at)), ["", ["ㅇ"]]];
    for (const [roman, jamo] of onsets) {
      if (!roman && prev && prev.final && prev.final !== "ㅇ") continue;
      const afterOnset = at + roman.length;
      if (!startsWithVowel(token, afterOnset)) continue;
      // The onset may be the previous syllable's final, carried onto this vowel.
      const options: { initial: string; carry: string | null }[] = jamo.map((j) => ({ initial: j, carry: null }));
      if (roman && prev && !prev.final) for (const c of CARRIED[roman] ?? []) options.push({ initial: "ㅇ", carry: c });
      // A final ㅎ before a vowel isn't heard (좋아요 → joayo).
      if (!roman && prev && !prev.final) options.push({ initial: "ㅇ", carry: "ㅎ" });
      for (const vowel of VOWEL_SET) {
        if (!token.startsWith(vowel, afterOnset)) continue;
        const afterVowel = afterOnset + vowel.length;
        const codas: [string, string[]][] = [["", [""]], ...CODAS.filter(([r]) => token.startsWith(r, afterVowel))];
        for (const [codaRoman, finals] of codas) {
          const next = afterVowel + codaRoman.length;
          // A written coda comes before a consonant or at the end (ng may come before a vowel: 고양이).
          if (codaRoman && codaRoman !== "ng" && next < token.length && startsWithVowel(token, next)) continue;
          for (const { initial, carry } of options) for (const final of finals) {
            if (carry && prev) prev.final = carry;
            pieces.push({ initial, vowel: VOWELS.indexOf(vowel), final });
            walk(next);
            pieces.pop();
            if (carry && prev) prev.final = "";
            if (out.length >= LIMIT) return;
          }
        }
      }
    }
  };
  walk(0);
  return out;
}

/** How common each syllable is in a lexicon of Korean (the app's words, their forms and the hint words). */
export function syllableCounts(lexicon: Iterable<string>): Map<string, number> {
  const counts = new Map<string, number>();
  for (const text of lexicon) for (const ch of text) if (/[가-힣]/.test(ch)) counts.set(ch, (counts.get(ch) ?? 0) + 1);
  return counts;
}

/** The Hangul a romanized word spells, most likely first: spellings that romanize back to it exactly, ranked by a whole
 *  known form, then by fewer and more common syllables, then by fewer final consonants. Empty when it can't be Korean. */
export function deromanizeWord(token: string, known: Set<string>, counts: Map<string, number>): string[] {
  const t = token.toLowerCase().replace(/[^a-z]/g, "");
  if (!t || t.length > 30) return [];
  const seen = new Set<string>();
  const fits = spellings(t).filter((c) => !seen.has(c) && seen.add(c) && romanize(c) === t);
  const score = (c: string) => {
    let s = known.has(c) ? 1000 : 0;
    // The longest known word or verb stem it starts with (좋아하고 starts with 좋아하, from 좋아하다).
    for (let n = c.length - 1; n >= 2; n--) if (known.has(c.slice(0, n)) || known.has(c.slice(0, n) + "다")) { s += 6 * n; break; }
    // Fewer syllables first (커피는, not 케오핀에운), then common syllables, then fewer final consonants.
    for (const ch of c) s += Math.log(1 + (counts.get(ch) ?? 0)) - 8 - (((ch.charCodeAt(0) - 0xac00) % 28) ? 0.5 : 0);
    return s;
  };
  return fits.map((c) => ({ c, s: score(c) })).sort((a, b) => b.s - a.s).map((x) => x.c);
}

/** The Korean romanized text spells, each word its most likely Hangul ("eoje haetgo" → 어제 했고); null when any word
 *  can't be Korean. */
export function deromanize(text: string, lexicon: Iterable<string>): string | null {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (!words.length || !words.every((w) => /^[A-Za-z'’\-]+[.,!?]*$/.test(w))) return null;
  const list = [...lexicon];
  const known = new Set(list);
  const counts = syllableCounts(list);
  const out: string[] = [];
  for (const w of words) {
    const best = deromanizeWord(w, known, counts)[0];
    if (!best) return null;
    out.push(best + w.replace(/^[^.,!?]*/, ""));
  }
  return out.join(" ");
}

const lexicons = new WeakMap<Word[], string[]>();

/** The Korean the app knows, word by word: each word and its forms, the words of its examples, and the hint words. */
export function koreanLexicon(words: Word[]): string[] {
  const cached = lexicons.get(words);
  if (cached) return cached;
  const out: string[] = Object.keys(hintWords).filter((key) => !/[ #-]/.test(key));
  const add = (text: string | undefined) => {
    if (text) for (const part of text.split(/\s+/)) { const w = part.replace(/[^가-힣]/g, ""); if (w) out.push(w); }
  };
  for (const w of words) {
    add(w.hangul);
    add(w.tenses?.present); add(w.tenses?.past); add(w.tenses?.future);
    for (const e of w.examples ?? []) add(e.korean);
  }
  lexicons.set(words, out);
  return out;
}
