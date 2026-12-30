// How a word or sentence is read, as it's shown under it. Everyone gets what the beginner's books in their own language show:
//
//   learning   speaks                            under the word
//   Korean     Japanese                          katakana (カダ)
//   Korean     anything else                     our letters (gada)
//   Japanese   Korean, Chinese                   kana (としょかん)
//   Japanese   anything else                     kana and our letters (としょかん · toshokan)
//   Chinese    everyone                          pinyin (túshūguǎn)
//   English    Chinese, Japanese                 phonetic symbols (/ˈlaɪbreri/)
//   English    anything else                     nothing
//   Spanish, Italian                             the noun with its article (la biblioteca), which isn't a reading
//
// What's kept (in the words, in guides, from Translate) is the same for all of them: our letters, a word's kana, the symbols. The rest is
// worked out here from the text itself. The same rules as Shared/Readings.swift and Android's core/Readings.kt (readings.cases.json).

import { hiragana, KANA_LETTERS, kanaLetters, learnedCode, piecesOf } from "./learned";
import type { Word } from "./models";
import { romanize, soundsOf, type Sound } from "./romanizer";
import { textLanguage } from "./text";

export type ReadingStyle = "as given" | "kana" | "katakana" | "none";
/** What someone who speaks `own` is shown. */
export function readingStyle(learning: string = learnedCode(), own: string = textLanguage()): ReadingStyle {
  if (learning === "ko") return own === "ja" ? "katakana" : "as given";
  if (learning === "ja") return own === "ko" || own === "zh-Hans" ? "kana" : "as given";
  if (learning === "en") return own === "ja" || own === "zh-Hans" ? "as given" : "none";
  return "as given";
}

/** The line under a text, from how it's kept (`given`). Empty when it would say nothing new. */
export function shownReading(text: string, given: string, learning: string = learnedCode(), own: string = textLanguage()): string {
  const style = readingStyle(learning, own);
  const shown = style === "none" ? "" : style === "katakana" ? katakana(text) : style === "kana" ? kana(text, given) : given;
  return shown === text ? "" : shown;
}

/** A word's line; the word itself when there's nothing to say. */
export const displayRomanization = (w: Pick<Word, "hangul" | "romanization" | "learning">): string =>
  shownReading(w.hangul, w.romanization || romanize(w.hangul), w.learning ?? "ko") || w.hangul;

/** The line that says how a text is read, under it: what's known of it (`given`), or a Korean one's own. */
export const readAs = (text: string, given?: string | null): string => shownReading(text, given || romanize(text));

/** What language the line is in, for its font and for screen readers: kana is Japanese, the rest is in Latin letters. */
export function languageOfReading(learning: string): string {
  if (learning === "ja" || readingStyle(learning) === "katakana") return "ja";
  return learning === "ko" || learning === "zh-Hans" ? `${learning.split("-")[0]}-Latn` : learning;
}

// ---------------------------------------------------------------- Korean in katakana

/** Each start of a syllable with a, i, u, e, o, ya, yu, yo, wa, we, wo and wi. */
const KATAKANA: Record<string, string[]> = Object.fromEntries(Object.entries({
  "": "ア イ ウ エ オ ヤ ユ ヨ ワ ウェ ウォ ウィ", k: "カ キ ク ケ コ キャ キュ キョ クァ クェ クォ クィ", g: "ガ ギ グ ゲ ゴ ギャ ギュ ギョ グァ グェ グォ グィ",
  n: "ナ ニ ヌ ネ ノ ニャ ニュ ニョ ヌァ ヌェ ヌォ ヌィ", t: "タ ティ トゥ テ ト テャ テュ テョ トァ トェ トゥォ トゥィ", d: "ダ ディ ドゥ デ ド デャ デュ デョ ドァ ドェ ドゥォ ドゥィ",
  r: "ラ リ ル レ ロ リャ リュ リョ ルァ ルェ ルォ ルィ", m: "マ ミ ム メ モ ミャ ミュ ミョ ムァ ムェ ムォ ムィ", p: "パ ピ プ ペ ポ ピャ ピュ ピョ プァ プェ プォ プィ",
  b: "バ ビ ブ ベ ボ ビャ ビュ ビョ ブァ ブェ ブォ ブィ", s: "サ シ ス セ ソ シャ シュ ショ スァ スェ スォ シュィ", ch: "チャ チ チュ チェ チョ チャ チュ チョ チュァ チェ チュォ チュィ",
  j: "ジャ ジ ジュ ジェ ジョ ジャ ジュ ジョ ジュァ ジェ ジュォ ジュィ", h: "ハ ヒ フ ヘ ホ ヒャ ヒュ ヒョ ファ フェ フォ フィ",
}).map(([onset, row]) => [onset, row.split(" ")]));
const VOWEL: Record<string, number> = { a: 0, i: 1, u: 2, eu: 2, ae: 3, e: 3, eo: 4, o: 4, ya: 5, yu: 6, yeo: 7, yo: 7, wa: 8, wae: 9, oe: 9, we: 9, wo: 10, wi: 11, ui: 11 };
const CODA: Record<string, string> = { "": "", k: "ク", n: "ン", t: "ッ", l: "ル", m: "ム", p: "プ", ng: "ン" };
/** A tense start ("kk") and the row it's written with. */
const TENSE: Record<string, string> = { kk: "k", tt: "t", pp: "p", ss: "s", jj: "ch" };
/** ㄱ, ㄷ, ㅂ and ㅈ sound voiced between vowels and after ㄴ, ㅁ, ㅇ and ㄹ, and not at the start or after another stop. */
const HARD: Record<string, string> = { g: "k", d: "t", b: "p", j: "ch" };

/** Korean as Japanese beginner's books write it: 학교에 가요 → ハッキョエ カヨ. */
export const katakana = (text: string): string => soundsOf(text).map((part) => (typeof part === "string" ? part : katakanaRun(part))).join("");

function katakanaRun(sounds: Sound[]): string {
  let out = "";
  sounds.forEach(({ onset, vowel, coda }, i) => {
    const before = i ? sounds[i - 1].coda : null, stop = before === "k" || before === "t" || before === "p";
    let row = onset === "l" ? "r" : onset;
    // A tense start doubles after a vowel (오빠 → オッパ), and is only the letter at the start or after a consonant (진짜 → チンチャ).
    if (TENSE[row]) { row = TENSE[row]; if (before === "") out += "ッ"; }
    else if (HARD[row] && (before === null || stop)) row = HARD[row];
    // 학교 → ハッキョ: a stop before the same sound is the small ッ.
    if (before === "k" && row === "k") out = out.replace(/ク$/, "ッ");
    if (before === "p" && row === "p") out = out.replace(/プ$/, "ッ");
    const y = vowel === "ye" || vowel === "yae";
    // 예 is イェ and 의 ウィ, but 계 is ケ and 희 ヒ.
    out += (y ? (row === "" ? "イェ" : KATAKANA[row][3]) : vowel === "ui" && row !== "" ? KATAKANA[row][1] : KATAKANA[row][VOWEL[vowel]]) + CODA[coda];
  });
  return out;
}

// ---------------------------------------------------------------- Japanese in kana

const HAN = /[\p{Script=Han}々〆ヶ]/u;
const KANA_RUN = /^[\p{Script=Hiragana}\p{Script=Katakana}ー]/u;

/** A text's kana: a word's from its line ("としょかん · toshokan"), a sentence's from our letters, with a space between its words. Empty for one
 *  that's written in kana already. */
function kana(text: string, given: string): string {
  if (given.includes(" · ")) return given.split(" · ")[0];
  if (!HAN.test(text)) return "";
  const pieces = piecesOf(text);
  let out = "", at = 0;
  // A built-in sentence knows how each of its words is read.
  if (pieces.length && pieces.every((p) => p.reading)) {
    for (const p of pieces) { out += text.slice(at, p.start) + (out && p.start === at ? " " : "") + kanaIn(p.text, p.reading!); at = p.end; }
    return out + text.slice(at);
  }
  return /[a-z]/i.test(given) ? kanaIn(text, given) : given;
}

/** Our letters and a sentence's marks alone, long vowels written out. */
const plain = (letters: string) => letters.normalize("NFC").toLowerCase().replace(/[’`]/g, "'").replace(/[âā]/g, "aa").replace(/[îī]/g, "ii").replace(/[ûū]/g, "uu").replace(/[êē]/g, "ee").replace(/[ôō]/g, "ou")
  .replace(/[^a-z',.?!]+/g, " ").replace(/\s+/g, " ").trim();
const RUNS = /[\p{Script=Hiragana}\p{Script=Katakana}ー]+|[\p{Script=Han}々〆ヶ\d０-９]+|[^\p{Script=Hiragana}\p{Script=Katakana}ー\p{Script=Han}々〆ヶ\d０-９]+/gu;
const isRead = (run: string) => /^[\p{Script=Han}々〆ヶ\d０-９]/u.test(run);

/** Whether a doubled consonant starts here, which is っ: "kko", "tcha". */
const doubled = (letters: string, at: number) => /[bcdfghjkprstwz]/.test(letters[at] ?? "") && (letters[at] === letters[at + 1] || letters.startsWith("tch", at));
const SYLLABLE = /(?:[kgnhbpmr]y|ch|sh|ts|dz|[kgsztdnhbpmrwyfjv])?[aiueo]|n(?![aiueoy])'?|m(?=[bpm])/y;
/** Where the syllable that starts here ends, with the っ before it, or 0. */
function syllable(letters: string, at: number): number {
  SYLLABLE.lastIndex = doubled(letters, at) ? at + 1 : at;
  return SYLLABLE.test(letters) ? SYLLABLE.lastIndex : 0;
}
const MARK: Record<string, string> = { "、": ",", "，": ",", "。": ".", "？": "?", "！": "!" };

/** A part of a text, to find in its letters: from where it starts, each place it can end, the likeliest first. */
type Part = (at: number) => number[];

/** A text with its Chinese characters written in kana, which is what's left of the letters once its own kana are taken out. */
function kanaIn(text: string, given: string): string {
  const letters = plain(given), runs = text.match(RUNS) ?? [];
  // First with each run of characters as one word of the letters, then as several (東京駅 "toukyou eki"); and both with は written on to the
  // word before it (今日は "konnichiwa").
  for (const [several, apart] of [[false, true], [true, true], [false, false], [true, false]]) {
    const parts = runs.flatMap((run, i): Part[] => (KANA_RUN.test(run) ? moras(letters, run, apart, isRead(runs[i + 1] ?? "")) : isRead(run) ? [characters(letters, several)]
      : /\p{L}/u.test(run) ? [(at) => Array.from({ length: letters.length - at + 1 }, (_, n) => at + n)] : [...run].map((c): Part => (at) => (letters[at] === (MARK[c] ?? c) ? [at + 1] : [at]))));
    const found = fit(letters, parts);
    if (!found) continue;
    let n = 0;
    return runs.map((run) => {
      const first = n;
      n += KANA_RUN.test(run) ? moras(letters, run, apart, false).length : isRead(run) || /\p{L}/u.test(run) ? 1 : [...run].length;
      return isRead(run) ? lettersKana(letters.slice(...found[first])) : run;
    }).join("");
  }
  // They don't fit together: all of it in kana.
  return letters.split(" ").map((w) => ({ wa: "は", o: "を", wo: "を", e: "へ" })[w] ?? lettersKana(w)).join(" ");
}

/** Where each part is in the letters, one after another with a space between them or none, up to the end; null when they don't fit. A place
 *  that led nowhere isn't tried again, so a long text with the wrong letters takes no time either. */
function fit(letters: string, parts: Part[]): [number, number][] | null {
  const nowhere = new Set<number>(), found: [number, number][] = [];
  const go = (n: number, from: number): boolean => {
    if (n === parts.length) return !/[a-z]/.test(letters.slice(from));
    const key = n * (letters.length + 1) + from;
    if (nowhere.has(key)) return false;
    for (const at of letters[from] === " " ? [from + 1, from] : [from]) for (const to of parts[n](at)) {
      found[n] = [at, to];
      if (go(n + 1, to)) return true;
    }
    nowhere.add(key);
    return false;
  };
  return go(0, 0) ? found : null;
}

/** Characters are whole syllables, the fewest first, and the っ that goes on in the kana after them (三つ "mit-tsu"). */
const characters = (letters: string, several: boolean): Part => (at) => {
  const ends: number[] = [];
  for (let to = syllable(letters, at); to; to = syllable(letters, several && letters[to] === " " ? to + 1 : to)) ends.push(to, ...(doubled(letters, to) ? [to + 1] : []));
  return ends;
};

/** What each kana of a run can be in our letters. The particles を and へ are words of their own there, and so is は after characters
 *  (`apart`). `on`: characters come after the run, so a っ at its end doubles their first letter. */
function moras(letters: string, run: string, apart: boolean, on: boolean): Part[] {
  const text = hiragana(run), out: Part[] = [];
  const is = (...all: string[]): Part => (at) => all.filter((l) => letters.startsWith(l, at)).map((l) => at + l.length);
  const alone = (at: number, size: number) => letters[at - 1] === " " && !/[a-z]/.test(letters[at + size] ?? "");
  for (let i = 0; i < text.length; i++) {
    const c = text[i], first = i === 0, last = i === text.length - 1;
    if (/[ゃゅょぁぃぅぇぉ]/.test(text[i + 1] ?? "")) out.push(is(kanaLetters(c + text[++i])));
    else if (c === "は") out.push((at) => is("ha", ...(!apart || !first || alone(at, 2) ? ["wa"] : []))(at));
    else if (c === "へ") out.push((at) => is("he", ...(alone(at, 1) ? ["e"] : []))(at));
    else if (c === "を") out.push((at) => is("wo", ...(alone(at, 1) ? ["o"] : []))(at));
    else if (c === "っ") out.push((at) => [...(doubled(letters, at) ? [at + 1] : []), ...(last && !on ? [at] : [])]);
    else out.push(c === "づ" ? is("zu", "du", "dzu") : c === "ぢ" ? is("ji", "di") : c === "ん" ? is("n'", "n", "m") : c === "ー" ? is("a", "i", "u", "e", "o", "") : is(kanaLetters(c)));
  }
  return out;
}

const FROM_LETTERS = new Map<string, string>();
for (const c of KANA_LETTERS.keys()) {
  if (!FROM_LETTERS.has(kanaLetters(c))) FROM_LETTERS.set(kanaLetters(c), c);
  if (/[きしちにひみりぎじびぴ]/.test(c)) for (const y of "ゃゅょ") FROM_LETTERS.set(kanaLetters(c + y), c + y);
}

/** Our letters in kana: "gakkou" → がっこう. */
function lettersKana(letters: string): string {
  let out = "";
  for (let i = 0; i < letters.length;) {
    const c = letters[i], next = letters[i + 1] ?? "";
    if (c === "'" || c === " ") { i++; continue; }
    if (/[bcdfghjkprstwz]/.test(c) && (!next || c === next || (c === "t" && letters.startsWith("ch", i + 1)))) { out += "っ"; i++; continue; }
    if ((c === "n" && !/[aiueoy]/.test(next)) || (c === "m" && /[bpm]/.test(next))) { out += "ん"; i++; continue; }
    const size = [4, 3, 2, 1].find((n) => FROM_LETTERS.has(letters.slice(i, i + n))) ?? 0;
    out += size ? FROM_LETTERS.get(letters.slice(i, i + size)) : c;
    i += size || 1;
  }
  return out;
}
