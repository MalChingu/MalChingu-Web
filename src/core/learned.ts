// The language someone learns, when that isn't Korean: English, Spanish, Italian, Japanese or Chinese. Korean's own rules are where they
// always were (gloss.ts, hints.ts, koreanWords.ts, romanizer.ts); those files ask here first.
//
// A language is two files in core/learn, made from the lists in Tools/languages/learn (malchingu-swift):
//  - <language>.json: its words, its sentences split into words, and every form of the words ("voy", "fui" → ir);
//  - <language>.<own language>.json: what all that means in the learner's own.
//
// The rules are the same in Shared/Learned.swift and Android's core/Learned.kt, and share learned.cases.json.

import { distance } from "./answerChecker";
import type { Example, Word } from "./models";
import { t, textLanguage } from "./text";

export type LearnedCode = "ko" | "en" | "es" | "it" | "ja" | "zh-Hans";

/** What a language's file has (Tools/languages/learn/build.mjs writes it). */
export interface LearnPack {
  /** "ir¦verb¦beginner¦(the line under it)¦fui¦voy¦voy a ir¦가다¦0:0 1:0,1 2:0": its Korean words, then its sentences by number, each
   *  with the numbers of the words in it that are this one. */
  words: string[];
  /** "[Voy=0] [a=1] [la=2] [escuela=3].": each word with the number of its small meaning, then "p" (past), "f" (future) or "n"
   *  (not), and in Japanese and Chinese ":" and how it's read. */
  sentences: string[];
  /** A small meaning's number (and "p", "f") → the words in every form that have it: "voy,vas,va". */
  forms: Record<string, string>;
  /** What can stand right behind a word and belongs to it: Japanese particles, 了, Spanish "-lo". "でした|p" makes it the past, and "~ました|p"
   *  only goes right behind a stem. */
  endings: string;
}
/** The same in the learner's own language, line by line: "andare¦(also right)¦è andato; …¦va; …". */
export interface LearnTexts { words: string[]; sentences: string[]; glosses: string[] }

/** One word of a sentence: where it is, its small meaning's number (null when the app doesn't know it) with its marks, and how it's read. */
export interface Piece { text: string; start: number; end: number; gloss: number | null; marks: string; reading: string | null }

interface Learned {
  code: LearnedCode;
  /** The built-in sentences, split. */
  sentences: Map<string, Piece[]>;
  forms: Map<string, { gloss: number; marks: string }>;
  /** Japanese verbs without their ending ("行き"): they need one behind them. */
  stems: Map<string, { gloss: number; marks: string }>;
  /** Longest first. */
  endings: { text: string; marks: string; stem: boolean }[];
  glosses: string[];
  /** How many characters the longest form has, and how many words. */
  longest: number;
  most: number;
}

const KOREAN: Learned = { code: "ko", sentences: new Map(), forms: new Map(), stems: new Map(), endings: [], glosses: [], longest: 0, most: 1 };
let now = KOREAN;

/** The language being learned. */
export const learnedCode = (): LearnedCode => now.code;
/** Whether it has no spaces between its words: Chinese and Japanese. */
export const learnedUnspaced = (code: string = now.code): boolean => code === "ja" || code === "zh-Hans";
/** Whether its writing isn't our alphabet, so its sentences have a line that says how they're read. */
export const learnedHasReading = (code: string = now.code): boolean => code === "ko" || learnedUnspaced(code);
/** Whether its verbs have a past form to practise. Chinese ones don't change. */
export const learnedHasForms = (code: string = now.code): boolean => code !== "zh-Hans";

// ---------------------------------------------------------------- reading the files

const PIECE = /\[([^\]=]+)=(\d*)([pnf]*)(?::([^\]]*))?\]/g;

/** "[Voy=0] [a=1]…" as the sentence and its words. */
export function readSplit(split: string): { text: string; pieces: Piece[] } {
  const pieces: Piece[] = [];
  let text = "", from = 0;
  for (const m of split.matchAll(PIECE)) {
    text += split.slice(from, m.index);
    pieces.push({ text: m[1], start: text.length, end: text.length + m[1].length, gloss: m[2] ? Number(m[2]) : null, marks: m[3], reading: m[4] ?? null });
    text += m[1];
    from = (m.index ?? 0) + m[0].length;
  }
  return { text: text + split.slice(from), pieces };
}

/** Letters in small and with one kind of apostrophe, as the forms are listed. */
const small = (text: string) => text.toLowerCase().replace(/’/g, "'");

const WIDE: Record<string, string> = { "。": ".", "、": ",", "，": ",", "？": "?", "！": "!", "：": ":", "；": ";", "「": "\"", "」": "\"", "“": "\"", "”": "\"" };

/** How a sentence is read, from its words': "Gakkou ni ikimasu." without the capital; "" for a language in our alphabet. */
function readingOf(text: string, pieces: Piece[]): string {
  let out = "", at = 0;
  for (const p of pieces) {
    for (const c of text.slice(at, p.start)) out = out.trimEnd() + (WIDE[c] ?? c);
    out += (out && !/["\s]$/.test(out) ? " " : "") + (p.reading ?? p.text);
    at = p.end;
  }
  for (const c of text.slice(at)) out = out.trimEnd() + (WIDE[c] ?? c);
  return out.trim();
}

/** Learns another language from now on; Korean when there's no pack. Its words come back for the word bank. */
export function setLearned(code: LearnedCode, pack: LearnPack | null, texts: LearnTexts | null): Word[] {
  if (code === "ko" || !pack || !texts) { now = KOREAN; return []; }
  const next: Learned = { ...KOREAN, code, sentences: new Map(), forms: new Map(), stems: new Map(), glosses: texts.glosses };
  const split = pack.sentences.map(readSplit);
  for (const { text, pieces } of split) next.sentences.set(text, pieces);
  for (const [key, list] of Object.entries(pack.forms)) {
    const [, number, marks] = key.match(/^(\d+)([pnf]*)$/)!;
    for (const form of list.split(",")) {
      const to = form.endsWith("~") ? next.stems : next.forms, text = small(form.replace(/~$/, ""));
      if (!to.has(text)) to.set(text, { gloss: Number(number), marks });
      next.longest = Math.max(next.longest, text.length);
      next.most = Math.max(next.most, text.split(" ").length);
    }
  }
  next.endings = pack.endings.split(",").filter(Boolean).map((e) => { const [text, marks = ""] = e.split("|"); return { text: text.replace("~", ""), marks, stem: text.startsWith("~") }; })
    .sort((a, b) => b.text.length - a.text.length);
  now = next;
  const readings = split.map(({ text, pieces }) => (learnedHasReading(code) ? readingOf(text, pieces) : ""));
  return pack.words.map((line, i) => {
    const [word, pos, level, under, past, present, future, , used] = line.split("¦");
    const [shown, also = "", was = "", is = ""] = texts.words[i].split("¦");
    const list = (field: string) => (field ? field.split("; ") : undefined);
    const forms = { dictionary: list(also), past: list(was), present: list(is) };
    return {
      id: `b-${code}:${word}`, hangul: word, romanization: under, meanings: shown.split("; "), pos: pos as Word["pos"], level: level as Word["level"], learning: code,
      ...(also || was || is ? { forms: Object.fromEntries(Object.entries(forms).filter(([, v]) => v)) } : {}),
      tenses: past ? { past, present, future } : null,
      examples: used.split(" ").map((use): Example => {
        const [n, asked] = use.split(":");
        return { korean: split[Number(n)].text, romanization: readings[Number(n)], english: texts.sentences[Number(n)], asked: asked.split(",").map(Number) };
      }),
    };
  });
}

// ---------------------------------------------------------------- a sentence's words

/** A sentence's words: as its file has them, or worked out for one that isn't built in (a guide's). */
export function piecesOf(sentence: string): Piece[] {
  return now.sentences.get(sentence) ?? (learnedUnspaced() ? unspacedPieces(sentence) : spacedPieces(sentence));
}

const LETTERS = /[\p{L}\p{M}]+(?:-[\p{L}\p{M}]+)*|\d+(?:[.,:]\d+)*%?|['’]/gu;

/** The words of a sentence with spaces. An apostrophe stays with the word before it in Italian ("l'amico" is "l'" and "amico"), and with
 *  the letters behind it in English ("it's" is "it" and "'s"; "don't" and "o'clock" are one). */
export function spacedWords(sentence: string, code: string = now.code): [number, number][] {
  const found: [number, number][] = [];
  const all = [...sentence.matchAll(LETTERS)].map((m): [number, number] => [m.index ?? 0, (m.index ?? 0) + m[0].length]);
  for (let i = 0; i < all.length; i++) {
    const [start, end] = all[i], last = found[found.length - 1];
    if (!/^['’]$/.test(sentence.slice(start, end))) { found.push([start, end]); continue; }
    const before = last && last[1] === start, next = all[i + 1], after = next && next[0] === end;
    if (code === "it" && before) { last[1] = end; continue; }
    if (code !== "en" || !before || !after) continue;
    const behind = small(sentence.slice(next[0], next[1]));
    if (behind === "t" || (behind === "clock" && small(sentence.slice(...last)) === "o")) last[1] = next[1];
    else found.push([start, next[1]]);
    i++;
  }
  return found;
}

const unaccented = (text: string) => text.normalize("NFD").replace(/[\u0300\u0301]/g, "").normalize("NFC");

/** A form the app knows; else the word without the pronoun behind it: "ayúdame" is "ayuda", "comprarlo" "comprar(e)". */
function known(text: string): { gloss: number; marks: string } | null {
  const own = now.forms.get(small(text));
  if (own) return own;
  for (const { text: ending } of learnedUnspaced() ? [] : now.endings) {
    if (text.length < ending.length + 2 || !small(text).endsWith(ending)) continue;
    const rest = small(text).slice(0, -ending.length);
    const found = now.forms.get(rest) ?? now.forms.get(unaccented(rest)) ?? now.forms.get(`${rest}e`);
    if (found) return found;
  }
  return null;
}

/** "ha" and "sono" in front of a past in Italian, "he" in Spanish: one word with it ("ha iniziato"). */
const HELPERS: Partial<Record<string, Set<string>>> = {
  it: new Set("ho hai ha abbiamo avete hanno sono sei è siamo siete".split(" ")), es: new Set("he has ha hemos habéis han había habías habíamos habían".split(" ")),
};

function spacedPieces(sentence: string): Piece[] {
  const words = spacedWords(sentence), out: Piece[] = [];
  for (let i = 0; i < words.length;) {
    let used = 1, hit: { gloss: number; marks: string } | null = null;
    // Several words that are one: "sono andato", "take off".
    for (let n = Math.min(now.most, words.length - i); n > 1 && !hit; n--) {
      const text = sentence.slice(words[i][0], words[i + n - 1][1]);
      if (/[^\p{L}\p{M}\d'’ -]/u.test(text)) continue;
      hit = now.forms.get(small(text)) ?? null;
      if (hit) used = n;
    }
    const start = words[i][0], next = words[i + 1];
    if (!hit && next && HELPERS[now.code]?.has(small(sentence.slice(start, words[i][1]))) && next[0] === words[i][1] + 1) {
      const past = now.forms.get(small(sentence.slice(...next)));
      if (past?.marks === "p" && /(?:[oaie]|[oa]s)$/.test(sentence.slice(...next))) { hit = past; used = 2; }
    }
    const end = words[i + used - 1][1], text = sentence.slice(start, end);
    hit ??= known(text);
    out.push({ text, start, end, gloss: hit?.gloss ?? null, marks: hit?.marks ?? "", reading: null });
    i += used;
  }
  return out;
}

const joined = (a: string, b: string) => ["p", "f", "n"].filter((m) => a.includes(m) || b.includes(m)).sort().join("");

/** The longest known word at a place in a text without spaces; a stem needs an ending behind it. */
function wordAt(text: string, at: number): { gloss: number; marks: string; end: number; stem: boolean } | null {
  for (let n = Math.min(now.longest, text.length - at); n > 0; n--) {
    const part = text.slice(at, at + n), word = now.forms.get(part);
    if (word) return { ...word, end: at + n, stem: false };
    const stem = now.stems.get(part);
    if (stem && endingAt(text, at + n, true)) return { ...stem, end: at + n, stem: true };
  }
  return null;
}
const endingAt = (text: string, at: number, stem: boolean) => now.endings.find((e) => e.stem === stem && text.startsWith(e.text, at));

/** Without spaces the longest word that fits is taken, with the particles or endings behind it. What the app doesn't know stays together
 *  until the next word it does. */
function unspacedPieces(sentence: string): Piece[] {
  const text = small(sentence), out: Piece[] = [];
  const letter = (c: string) => /[\p{L}\p{M}\p{N}ー々]/u.test(c), han = (c: string) => /[\p{Script=Han}々]/u.test(c);
  let unknown = -1;
  const close = (end: number) => {
    if (unknown >= 0) out.push({ text: sentence.slice(unknown, end), start: unknown, end, gloss: null, marks: "", reading: null });
    unknown = -1;
  };
  for (let i = 0; i < text.length;) {
    if (!letter(text[i])) { close(i); i++; continue; }
    const word = wordAt(text, i);
    // One character behind one the app doesn't know is a part of that word: 漢字.
    if (!word || (unknown >= 0 && word.end === i + 1 && han(text[i]) && han(text[i - 1]))) {
      // A particle behind a word the app doesn't know belongs to it.
      const ending = unknown >= 0 && !word ? endingAt(text, i, false) : undefined;
      if (ending) { i += ending.text.length; close(i); continue; }
      if (unknown < 0) unknown = i;
      i++;
      continue;
    }
    close(i);
    let { end, marks } = word;
    const first = word.stem ? endingAt(text, end, true) : undefined;
    if (first) { marks = joined(marks, first.marks); end += first.text.length; }
    for (let e = endingAt(text, end, false); e; e = endingAt(text, end, false)) {
      // パーティーは|とても: a longer word starts here, not the particle と.
      const next = wordAt(text, end);
      if (next && next.end - end > e.text.length) break;
      marks = joined(marks, e.marks);
      end += e.text.length;
    }
    out.push({ text: sentence.slice(i, end), start: i, end, gloss: word.gloss, marks, reading: null });
    i = end;
  }
  close(text.length);
  return out;
}

/** A word's small meaning as it's shown: "ir (pasado)", "not eat". Null when there's none. */
export function pieceMeaning(piece: Pick<Piece, "gloss" | "marks">): string | null {
  const meaning = piece.gloss === null ? "" : now.glosses[piece.gloss] ?? "";
  if (!meaning) return null;
  const past = piece.marks.includes("p");
  if (piece.marks.includes("n")) return past ? t("not {meaning} (past)", { meaning }) : t("not {meaning}", { meaning });
  return past ? t("{meaning} (past)", { meaning }) : piece.marks.includes("f") ? t("{meaning} (future)", { meaning }) : meaning;
}

// ---------------------------------------------------------------- the word a card asks for

/** A word as it's compared: small, without accents, articles in brackets, "…" and question marks. */
const plain = (text: string) => unaccented(small(text)).replace(/[¿?¡!…。？！.]/g, "").trim();

/** Whether two forms are the same word but for capitals, accents and marks: "¿Cómo estás?" and "cómo estás". */
export const sameWord = (a: string, b: string) => plain(a) === plain(b) && plain(a) !== "";

type Asked = Pick<Word, "hangul"> & Partial<Pick<Word, "tenses">>;

/** Which of a sentence's words are the one a card asks for, by number: as its file says (`asked`), or worked out for a sentence in a
 *  guide, by how the word and its forms are written, by its meaning, or by how it starts. */
export function askedPieces(sentence: string, word: Asked, asked?: number[]): number[] {
  if (asked) return asked;
  const pieces = piecesOf(sentence);
  const wanted = [word.hangul, word.tenses?.past, word.tenses?.present, word.tenses?.future].filter((f): f is string => !!f).map(plain).sort((a, b) => b.length - a.length);
  const text = unaccented(small(sentence));
  for (const form of wanted) {
    for (let at = text.indexOf(form); at >= 0; at = text.indexOf(form, at + 1)) {
      const whole = learnedUnspaced() || (!/[\p{L}\p{N}]/u.test(text[at - 1] ?? "") && !/[\p{L}\p{N}]/u.test(text[at + form.length] ?? ""));
      if (whole) return pieces.flatMap((p, i) => (p.start < at + form.length && p.end > at ? [i] : []));
    }
  }
  const own = now.forms.get(small(word.hangul));
  const same = own ? pieces.flatMap((p, i) => (p.gloss === own.gloss ? [i] : [])) : [];
  if (same.length) return same;
  // "comprar" in "compramos": the same start, as long as it's most of the word.
  const start = learnedUnspaced() ? word.hangul.replace(/[ぁ-ん]+$/, "") : plain(word.hangul).slice(0, Math.max(3, plain(word.hangul).length - 3));
  return start.length < (learnedUnspaced() ? 1 : 3) ? [] : pieces.flatMap((p, i) => (unaccented(small(p.text)).startsWith(start) ? [i] : []));
}

/** Where the word is in a sentence, to highlight it: one stretch for words side by side. */
export function askedSpans(sentence: string, word: Asked, asked?: number[]): [number, number][] {
  const pieces = piecesOf(sentence), out: [number, number][] = [];
  let last = -2;
  for (const i of askedPieces(sentence, word, asked)) {
    if (!pieces[i]) continue;
    if (i === last + 1) out[out.length - 1][1] = pieces[i].end;
    else out.push([pieces[i].start, pieces[i].end]);
    last = i;
  }
  return out;
}

/** A sentence's words with what's around them (a comma, "¿"), each with its small meaning, for hints. */
export function piecesToShow(sentence: string): { text: string; piece: Piece; number: number }[] {
  const pieces = piecesOf(sentence);
  return pieces.map((piece, i) => {
    const from = i === 0 ? 0 : piece.start, to = pieces[i + 1]?.start ?? sentence.length;
    return { text: `${sentence.slice(from, piece.start)}${piece.text}${sentence.slice(piece.end, to)}`.trim(), piece, number: i };
  });
}

// ---------------------------------------------------------------- which of the two languages a text is in

const COMMON: Partial<Record<string, string>> = {
  en: "the a an is are am was were be been to of and in on at it this that i you he she we they my your his her our their for with not don't do does did have has had will would can what where when how who why there from but or if so very i'm it's",
  es: "a el la los las un una unos unas de del al que y es son está están estoy soy eres fue era en con por para no se me te lo le nos su mi tu este esta eso qué cómo dónde cuándo quién hay muy más pero porque si sí ya yo él ella",
  it: "a il lo la i gli le un uno una di del della dei delle al alla da dal in nel nella con su per tra che e è sono sei siamo ho hai ha non si mi ti ci vi questo questa quello cosa come dove quando chi c'è molto più ma perché se sì io lui lei l' un' dell' all'",
};
const common = new Map(Object.entries(COMMON).map(([code, words]) => [code, new Set(words!.split(" "))]));

type Script = "latin" | "hangul" | "han";
const scriptOf = (code: string): Script => (code === "ko" ? "hangul" : learnedUnspaced(code) ? "han" : "latin");
const SCRIPT: Record<Script, RegExp> = { latin: /\p{Script=Latin}/u, hangul: /[\u1100-\u11ff\u3130-\u318f\uac00-\ud7a3]/u, han: /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u };
const KANA = /[\p{Script=Hiragana}\p{Script=Katakana}]/u;

/** Which of the learner's two languages a text is in: told by its letters when they differ, else by its words. Null when it could be
 *  either. `own` is the learner's own language. */
export function writtenIn(text: string, own: string = textLanguage()): "learned" | "own" | null {
  const code = now.code, a = scriptOf(code), b = scriptOf(own);
  if (a !== b) return SCRIPT[a].test(text) ? "learned" : SCRIPT[b].test(text) ? "own" : null;
  if (a === "hangul") return null;
  if (a === "han") {
    if (!SCRIPT.han.test(text)) return null;
    if (KANA.test(text)) return code === "ja" ? "learned" : "own";
    if (now.forms.has(small(text.trim()))) return "learned";
    // A Japanese sentence nearly always has kana in it.
    return [...text].filter((c) => SCRIPT.han.test(c)).length >= 5 ? (code === "zh-Hans" ? "learned" : "own") : null;
  }
  if (!SCRIPT.latin.test(text)) return null;
  if (/[ñ¿¡]/i.test(text) && (code === "es" || own === "es")) return code === "es" ? "learned" : "own";
  const meanings = ownWords();
  let learned = 0, theirs = 0;
  for (const [start, end] of spacedWords(text)) {
    const word = small(text.slice(start, end));
    learned += common.get(code)?.has(word) ? 2 : known(word) ? 1 : 0;
    theirs += common.get(own)?.has(word) ? 2 : meanings.has(word) ? 1 : 0;
  }
  return learned === theirs ? null : learned > theirs ? "learned" : "own";
}

/** Whether a word is one of the learned language, as far as the app knows. */
export const isLearnedWord = (word: string): boolean => !!common.get(now.code)?.has(small(word)) || known(word) !== null;
/** Whether a word (in small letters) is one of the learner's own language, as far as the app knows. */
export const isOwnWord = (word: string): boolean => !!common.get(textLanguage())?.has(word) || ownWords().has(word);

let ownFor: string[] | null = null;
let ownSet = new Set<string>();
/** The words of the small meanings: the learner's own language, as far as the app knows it. */
function ownWords(): Set<string> {
  if (ownFor !== now.glosses) {
    ownFor = now.glosses;
    ownSet = new Set(now.glosses.flatMap((g) => small(g).split(/[^\p{L}\p{M}']+/u)).filter(Boolean));
  }
  return ownSet;
}

/** Only what's in the learned language, to read it aloud: "学校 (gakkou)" → "学校", "Meaning of ir" → "" (it can't be told apart). */
export function learnedToSay(text: string, own: string = textLanguage()): string {
  const bare = text.replace(/[(（][^)）]*[)）]/g, " ").replace(/\[[^\]]*\]/g, " ").replace(/_{2,}/g, " … ");
  const mine = scriptOf(now.code);
  if (mine === scriptOf(own)) return writtenIn(bare, own) === "own" ? "" : bare.replace(/\s+/g, " ").trim();
  const run = mine === "han" ? /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー々][\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー々\d\s。、，,.？！?!…]*/gu
    : /\p{Script=Latin}[\p{Script=Latin}\p{M}\d\s'’.,?!¿¡…-]*/gu;
  return (bare.match(run) ?? []).map((r) => r.trim()).filter(Boolean).join(", ");
}

// ---------------------------------------------------------------- how it's read

export const KANA_LETTERS = new Map(("あa いi うu えe おo かka きki くku けke こko がga ぎgi ぐgu げge ごgo さsa しshi すsu せse そso ざza じji ずzu ぜze ぞzo "
  + "たta ちchi つtsu てte とto だda ぢji づzu でde どdo なna にni ぬnu ねne のno はha ひhi ふfu へhe ほho ばba びbi ぶbu べbe ぼbo ぱpa ぴpi ぷpu ぺpe ぽpo "
  + "まma みmi むmu めme もmo やya ゆyu よyo らra りri るru れre ろro わwa をo んn ゔvu").split(" ").map((x) => [x[0], x.slice(1)]));
const SMALL_KANA: Record<string, string> = { "ゃ": "ya", "ゅ": "yu", "ょ": "yo", "ぁ": "a", "ぃ": "i", "ぅ": "u", "ぇ": "e", "ぉ": "o" };
export const hiragana = (text: string) => text.replace(/[\u30a1-\u30f6]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));

/** Kana in our letters, as typed: がっこう → "gakkou", コーヒー → "koohii". */
export function kanaLetters(kana: string): string {
  const text = hiragana(kana);
  let out = "", double = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i], y = SMALL_KANA[text[i + 1]];
    if (c === "っ") { double = true; continue; }
    if (c === "ー") { out += out.slice(-1); continue; }
    let r = KANA_LETTERS.get(c) ?? SMALL_KANA[c] ?? c;
    if (y) {
      if (/^y/.test(y)) r = /^(shi|chi|ji)$/.test(r) ? r.slice(0, -1) + y.slice(1) : r.slice(0, -1) + y;
      else r = (r.length > 1 ? r.slice(0, -1) : c === "う" ? "w" : r) + y;
      i++;
    }
    if (double) { r = (r.startsWith("ch") ? "t" : r[0]) + r; double = false; }
    if (out.endsWith("n") && text[i - (y ? 2 : 1)] === "ん" && /^[aiueoy]/.test(r)) out += "'";
    out += r;
  }
  return out;
}

/** A Japanese word's kana from the line under it ("としょかん · toshokan"), or the word itself when it's written in kana. */
const kanaOf = (word: Pick<Word, "hangul" | "romanization">) => (word.romanization.includes(" · ") ? word.romanization.split(" · ")[0] : word.hangul);

/** How a form of a word is read: "行きました" of 行く (いく) → "いきました · ikimashita". "" when nothing has to be said. */
export function formReading(form: string, word: Pick<Word, "hangul" | "romanization" | "learning">): string {
  const code = word.learning ?? "ko";
  if (code !== "ja" || !form) return "";
  if (form === word.hangul) return word.romanization;
  const kana = formKana(form, word);
  return kana === form ? kanaLetters(kana) : `${kana} · ${kanaLetters(kana)}`;
}

function formKana(form: string, word: Pick<Word, "hangul" | "romanization">): string {
  const kana = kanaOf(word), w = word.hangul;
  // 来る is くる, but 来ました is きました.
  if (/来る$/.test(w) && kana.endsWith("くる")) return kana.slice(0, -2) + form.slice(w.length - 2).replace(/^来/, "き");
  let same = 0;
  while (same < Math.min(w.length, kana.length) && w[w.length - 1 - same] === kana[kana.length - 1 - same]) same++;
  const stem = w.slice(0, w.length - same), read = kana.slice(0, kana.length - same);
  return form.startsWith(stem) ? read + form.slice(stem.length) : form;
}

// ---------------------------------------------------------------- answers in the learned language

const WHO: Partial<Record<string, string[]>> = {
  en: ["i", "you", "he", "she", "it", "we", "they"], es: ["yo", "tu", "el", "ella", "usted", "nosotros", "nosotras", "ellos", "ellas", "ustedes"],
  it: ["io", "tu", "lui", "lei", "noi", "voi", "loro"],
};
const ARTICLES: Partial<Record<string, string[]>> = {
  en: ["the", "a", "an", "to"], es: ["el", "la", "los", "las", "un", "una"], it: ["il", "lo", "la", "i", "gli", "le", "un", "uno", "una", "l'", "un'"],
};
/** Letters and digits only, in one width; Latin ones without accents. */
const letters = (text: string) => unaccented(small(text.normalize("NFKC"))).replace(/[(（][^)）]*[)）]/g, " ").replace(/[^\p{L}\p{N}']+/gu, " ").trim();
/** Pinyin and Japanese letters however long vowels and tones are written: "túshūguǎn", "tushuguan"; "koohii", "kōhī", "kohi". */
export const looseReading = (text: string) => small(text).normalize("NFD").replace(/[^a-z]/g, "").replace(/ou|oo/g, "o").replace(/uu/g, "u").replace(/aa/g, "a").replace(/ei|ee/g, "e").replace(/ii/g, "i");

/** An answer in English, Spanish or Italian without what it can do without in front: who did it, or the article. */
function withoutFront(text: string, code: string): string {
  const words = letters(text).replace(/^(l|un)'/, "$1' ").replace(/\bi'll\b/g, "i will").split(" ");
  const spare = [...(WHO[code] ?? []), ...(ARTICLES[code] ?? [])];
  while (words.length > 1 && spare.includes(words[0])) words.shift();
  return words.join(" ").replace(/'/g, "");
}

/** Whether something typed or said in the learned language is the word or form that was asked for. Accents and who did it can be left
 *  out ("fui", "yo fui"), an Italian past can be a woman's ("sono andata"), and Japanese and Chinese can be typed as they're read, in
 *  kana or in our letters. `reading` is the line under it ("としょかん · toshokan", "túshūguǎn"). */
export function learnedRight(given: string, wanted: string, reading = "", code: string = now.code): boolean {
  if (!letters(given)) return false;
  if (learnedUnspaced(code)) {
    const key = (text: string) => hiragana(letters(text)).replace(/ /g, "");
    if (key(given) === key(wanted)) return true;
    const [kana, latin] = reading.includes(" · ") ? reading.split(" · ") : ["", reading];
    if (kana && key(given) === key(kana)) return true;
    return /^[\p{Script=Latin}\p{M}\s'’.,?!-]+$/u.test(given.trim()) && !!latin && looseReading(given) === looseReading(latin);
  }
  const a = withoutFront(given, code), b = withoutFront(wanted, code);
  if (a === b) return true;
  // "sono andata", "si è alzata": the past with "essere" follows who did it.
  const past = code === "it" && /^(?:(?:mi|ti|si|ci|vi|me ne|se ne) )?(?:sono|sei|e|siamo|siete) .*[oaie]$/;
  return !!past && past.test(b) && past.test(a) && a.slice(0, -1) === b.slice(0, -1);
}

/** Whether what was heard is the answer. The answer can have several, split by "/" or "·", and notes in brackets. What a recogniser writes
 *  differs in small things (a comma, "3" for "three"), so a long answer may be one letter in ten off. */
export function learnedSaid(heard: string, answer: string, code: string = now.code): boolean {
  const key = (text: string) => hiragana(letters(text)).replace(/[ ']/g, "");
  const said = key(heard);
  if (!said) return false;
  return answer.split(/[/·]/).map((a) => a.trim()).filter(Boolean).some((a) => {
    if (learnedRight(heard, a, "", code)) return true;
    const wanted = key(a), slips = Math.floor(wanted.length / 10);
    return slips > 0 && distance(said, wanted, slips) <= slips;
  });
}
