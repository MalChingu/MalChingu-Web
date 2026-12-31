// What a purple Korean form in a guide's notes means, from what the app already knows: a small table of
// endings and particles, then the learner's words (guide words and My Words first, then the built-in ones)
// and their tenses. Free and offline; anything else goes to the browser's translator, if it has one.
// The same rules as Shared/Gloss.swift and Android's core/Gloss.kt; the three share gloss-cases.json.

import { formReading, learnedCode, learnedUnspaced, pieceMeaning, piecesOf, sameWord } from "./learned";
import { endingSays, koreanForm } from "./koreanForms";
import type { Word } from "./models";
import { containsHangul, romanize } from "./romanizer";
import { commas, msg, t } from "./text";

/** `word` is the word the form comes from (마셨어요 → 마시다), so its page can be opened; null for a bare ending or particle. */
export interface Gloss { form: string; romanization: string; meaning: string; word: Word | null }

const TABLE: Record<string, string> = {
  "-았어요": msg("Past ending, after ㅏ or ㅗ"),
  "-었어요": msg("Past ending, after other vowels"),
  "-했어요": msg("Past of 하다 verbs"),
  "-아요": msg("Present ending, after ㅏ or ㅗ"),
  "-어요": msg("Present ending, after other vowels"),
  "-해요": msg("Present of 하다 verbs"),
  "-지 않아요": msg("Not (after a verb stem)"),
  "-지 않았어요": msg("Did not (after a verb stem)"),
  "-고": msg("And (links two verbs)"),
  "-는데": msg("But / and (sets the scene)"),
  "-(으)ㄹ 거예요": msg("Future ending"),
  "-ㄹ 거예요": msg("Future ending"),
  "-을 거예요": msg("Future ending"),
  "ㅆ": msg("Past marker"),
  "안": msg("Not (before a verb)"),
  "은/는": msg("Topic marker"),
  "은": msg("Topic marker (after a consonant)"),
  "는": msg("Topic marker (after a vowel)"),
  "이/가": msg("Subject marker"),
  "이": msg("Subject marker (after a consonant)"),
  "가": msg("Subject marker (after a vowel)"),
  "을/를": msg("Object marker"),
  "을": msg("Object marker (after a consonant)"),
  "를": msg("Object marker (after a vowel)"),
  "제가": msg("I (polite, as the subject)"),
  "내가": msg("I (casual, as the subject)"),
  "네가": msg("You (casual, as the subject)"),
  "니가": msg("You (casual, as the subject; spoken)"),
  "저는": msg("I (polite, as the topic)"),
  "나는": msg("I (casual, as the topic)"),
};

/** Longest first, so 에서는 is tried before 에서 and 는, and 이랑 before 랑. */
const PARTICLES: [string, string][] = [
  ["에서는", msg("at / from (as the topic)|particle")], ["에게는", msg("to (as the topic)|particle")], ["한테는", msg("to (as the topic)|particle")],
  ["께서는", msg("topic (polite)|particle")], ["에서도", msg("at / from, too|particle")], ["에게서", msg("from|particle")], ["한테서", msg("from|particle")],
  ["에서", msg("at / from|particle")], ["에는", msg("at / in (as the topic)|particle")], ["에도", msg("at / to, too|particle")], ["에게", msg("to|particle")], ["한테", msg("to|particle")],
  ["께서", msg("subject (polite)|particle")], ["까지", msg("until / to|particle")], ["부터", msg("from|particle")], ["보다", msg("than|particle")], ["처럼", msg("like|particle")], ["만큼", msg("as much as|particle")], ["마다", msg("every|particle")], ["밖에", msg("only|particle")], ["까지는", msg("until / to|particle")], ["부터는", msg("from|particle")], ["으로는", msg("by / to|particle")], ["로는", msg("by / to|particle")],
  ["으로", msg("by / to|particle")], ["이나", msg("or|particle")], ["하고", msg("and / with|particle")], ["이랑", msg("and / with|particle")], ["랑", msg("and / with|particle")],
  ["은", msg("topic|particle")], ["는", msg("topic|particle")], ["이", msg("subject|particle")], ["가", msg("subject|particle")], ["을", msg("object|particle")], ["를", msg("object|particle")],
  ["와", msg("and / with|particle")], ["과", msg("and / with|particle")], ["로", msg("by / to|particle")], ["도", msg("also|particle")], ["만", msg("only|particle")], ["께", msg("to|particle")],
  ["에", msg("at / to|particle")], ["의", msg("'s|particle")], ["나", msg("or|particle")],
];

const OPENERS = new Set([..." \t\"'“”‘’([{"]);
const CLOSERS = new Set([..." \t\"'“”‘’)]}.,!?…:;·✓✗"]);

/** Trims quotes, brackets and punctuation; a leading ~ means an ending, like -. */
export function cleanForm(form: string): string {
  const chars = Array.from(form);
  let start = 0, end = chars.length;
  while (start < end && OPENERS.has(chars[start])) start++;
  while (end > start && CLOSERS.has(chars[end - 1])) end--;
  const s = chars.slice(start, end).join("");
  return s.startsWith("~") || s.startsWith("～") ? "-" + s.slice(1) : s;
}

/** The sentences around a word's meaning, which always comes last: Translate has it in bold under the rest. `shortMeaning` (hints.ts) reads
 *  it back out of them. */
export const GLOSS = {
  past: msg("Past of {word} · {meaning}"),
  present: msg("Present of {word} · {meaning}"),
  future: msg("Future of {word} · {meaning}"),
  not: msg("Not · {word} · {meaning}"),
  notPast: msg("Not (past) · {word} · {meaning}"),
  and: msg("{word} + -고 (and) · {meaning}"),
  notAnd: msg("Not · {word} + -고 (and) · {meaning}"),
  ending: msg("{word} + {ending} · {meaning}"),
  endingSays: msg("{word} + {ending} ({note}) · {meaning}"),
};

type Hit = { word: Word; tense: "past" | "present" | "future" | null };
type Explained = { meaning: string; word: Word | null };

function find(s: string, words: Word[], tenses = true): Hit | null {
  const word = words.find((w) => w.hangul === s);
  if (word) return { word, tense: null };
  if (!tenses) return null;
  for (const w of words) {
    const { tenses: forms } = w;
    if (!forms) continue;
    if (forms.past === s) return { word: w, tense: "past" };
    if (forms.present === s) return { word: w, tense: "present" };
    if (forms.future === s) return { word: w, tense: "future" };
  }
  return null;
}

const first = (w: Word) => w.meanings[0] ?? "";
const say = (sentence: string, word: Word): Explained => ({ word, meaning: t(sentence, { word: word.hangul, meaning: first(word) }) });

const describe = (h: Hit): Explained => h.tense ? say(GLOSS[h.tense], h.word) : { word: h.word, meaning: first(h.word) };

const negative = (h: Hit, past = h.tense === "past"): Explained => say(past ? GLOSS.notPast : GLOSS.not, h.word);

/** Topic, subject and object: what a word does in its sentence, nothing about what it means. */
const MARKERS = new Set(["은", "는", "이", "가", "을", "를", "께서", "께서는", "は", "が", "を"]);

/** A noun with its particle: 기분이 is "기분 + 이 · mood", and 학교에서 "학교 + 에서 (at / from) · school". `named`: also what a topic, subject or
 *  object marker is, for why an answer is wrong. */
function withParticle(noun: Word, particle: string, name: string, named: boolean): Explained {
  // "subject (polite)" and "at / from (as the topic)" say two things.
  const said = t(name), two = /^(.+?)\s*[(（]([^)）]+)[)）]$/.exec(said), what = two?.[1] ?? said, more = two?.[2] ?? "";
  const note = MARKERS.has(particle) && !named ? more : commas(what, more);
  return { word: noun, meaning: t(note ? GLOSS.endingSays : GLOSS.ending, { word: noun.hangul, ending: particle, note, meaning: first(noun) }) };
}

/** 덥고 → 덥다 + -고; `not` after 안. */
function connective(s: string, words: Word[], not = false): Explained | null {
  if (s.length < 2 || !s.endsWith("고")) return null;
  const h = find(s.slice(0, -1) + "다", words, false);
  return h ? say(not ? GLOSS.notAnd : GLOSS.and, h.word) : null;
}

function explain(s: string, words: Word[], named: boolean): Explained | null {
  // The table's own entry ("는", "-했어요" with its dash; 제가 is a word too), then the word itself (했어요 is 하다's past:
  // "to do"), then a bare ending ("았어요" → "-았어요").
  if (TABLE[s]) return { meaning: t(TABLE[s]), word: find(s, words, false)?.word ?? null };
  const hit = find(s, words);
  if (hit) return describe(hit);
  const ending = s.startsWith("-") ? undefined : TABLE["-" + s];
  if (ending) return { meaning: t(ending), word: null };

  if (s.startsWith("안 ")) {
    const rest = s.slice(2).trim();
    const h = find(rest, words);
    if (h) return negative(h);
    const c = connective(rest, words, true);
    if (c) return c;
  }
  // 공부 안 해요: with 하다 verbs, 안 goes right before 해요.
  for (const [ending, past] of [[" 안 했어요", true], [" 안 해요", false]] as const) {
    if (s.length > ending.length && s.endsWith(ending)) {
      const h = find(s.slice(0, -ending.length) + "하다", words, false);
      if (h) return negative(h, past);
    }
  }
  for (const [ending, past] of [["지 않았어요", true], ["지 않아요", false]] as const) {
    if (s.length > ending.length && s.endsWith(ending)) {
      const h = find(s.slice(0, -ending.length) + "다", words, false);
      if (h) return negative(h, past);
    }
  }
  const c = connective(s, words);
  if (c) return c;

  for (const [particle, name] of PARTICLES) {
    if (s.length > particle.length && s.endsWith(particle)) {
      const h = find(s.slice(0, -particle.length), words, false);
      if (h) return withParticle(h.word, particle, name, named);
    }
  }
  return null;
}

const PAST = msg("Past ending"), NOW = msg("Doing it now"), PERSON = msg("With he, she or it, or more than one"), DICTIONARY = msg("Ending of a verb in the dictionary"),
  DONE = msg("Done (after a helping verb)"), HOW = msg("How something is done");
/** Small words and endings, which are on their own in the notes: Japanese's and Chinese's, and the others' after a hyphen ("-ed"). */
const LEARNED_TABLE: Partial<Record<string, Record<string, string>>> = {
  en: { ed: PAST, ied: PAST, ing: NOW, s: PERSON, es: PERSON, ies: PERSON, er: msg("More (comparing two)"), est: msg("The most"), ly: HOW, "n't": msg("Not (short form)") },
  es: { ar: DICTIONARY, er: DICTIONARY, ir: DICTIONARY, ando: NOW, iendo: NOW, ado: DONE, ido: DONE, mente: HOW },
  it: { are: DICTIONARY, ere: DICTIONARY, ire: DICTIONARY, ando: NOW, endo: NOW, ato: DONE, uto: DONE, ito: DONE, mente: HOW },
  ja: {
    は: msg("Topic marker"), が: msg("Subject marker"), を: msg("Object marker"), に: msg("at / to|particle"), で: msg("at / by|particle"), へ: msg("to|particle"),
    と: msg("and / with|particle"), も: msg("also|particle"), の: msg("'s|particle"), から: msg("from|particle"), まで: msg("until / to|particle"), より: msg("than|particle"),
    だけ: msg("only|particle"), や: msg("and (among others)|particle"), か: msg("Question ending"), ね: msg("right?|at the end of a sentence"), よ: msg("you know|at the end of a sentence"),
    です: msg("Polite ending"), ます: msg("Polite ending"), でした: msg("Polite past ending"), ました: msg("Polite past ending"), ません: msg("Not (polite ending)"),
    ませんでした: msg("Did not (polite ending)"), て: msg("And (links two verbs)"), た: msg("Past marker"), ない: msg("Not (after a verb stem)"), たい: msg("Want to (after a verb)"),
    ましょう: msg("Let's (after a verb)"), てください: msg("Please (after a verb)"), い: msg("Ending of い adjectives"), かった: msg("Past ending of い adjectives"),
  },
  "zh-Hans": {
    了: msg("Done, or a change"), 过: msg("Has been done before"), 着: msg("Still going on"), 的: msg("'s|particle"), 吗: msg("Question ending"), 呢: msg("And …? (at the end of a question)"),
    吧: msg("Suggestion ending"), 把: msg("Object marker"), 被: msg("By (someone did it)"), 个: msg("Counting word"), 本: msg("Counting word"),
  },
};
const JAPANESE_PARTICLES = ["から", "まで", "より", "だけ", "は", "が", "を", "に", "で", "へ", "と", "も", "の", "や"];

/** A form of another language someone learns: one of their words or its past, present or future, else what the sentences' small
 *  meanings say of it ("comprarlo" → comprar). Several words at once are for the translator. */
function learnedGloss(s: string, words: Word[], named: boolean): Gloss | null {
  if (!s) return null;
  const word = words.find((w) => sameWord(s, w.hangul));
  if (word) return { form: s, romanization: word.romanization, meaning: first(word), word };
  for (const w of words) {
    const tense = (["past", "present", "future"] as const).find((t) => w.tenses?.[t] && sameWord(s, w.tenses[t]));
    if (tense) return { form: s, romanization: formReading(w.tenses![tense], w), ...say(GLOSS[tense], w) };
  }
  const table = LEARNED_TABLE[learnedCode()] ?? {}, bare = s.replace(/^[-〜]/, ""), fixed = learnedUnspaced() || bare !== s ? table[bare] : undefined;
  if (fixed) return { form: s, romanization: "", meaning: t(fixed), word: null };
  const particle = learnedCode() === "ja" ? JAPANESE_PARTICLES.find((p) => s.length > p.length && s.endsWith(p)) : undefined, noun = particle && words.find((w) => sameWord(s.slice(0, -particle.length), w.hangul));
  if (particle && noun) return { form: s, romanization: "", ...withParticle(noun, particle, table[particle], named) };
  const pieces = piecesOf(s), [piece] = pieces;
  if (pieces.length !== 1 || !piece) return null;
  const meaning = pieceMeaning(piece);
  if (!meaning) return null;
  const from = words.find((w) => w.learning && w.id.startsWith("b-") && piecesOf(w.hangul).length === 1 && piecesOf(w.hangul)[0].gloss === piece.gloss) ?? null;
  return { form: s, romanization: "", meaning, word: from };
}

/** Null when the form isn't Korean or the app doesn't know it. `named`: see withParticle. */
export function gloss(form: string, words: Word[], named = false): Gloss | null {
  const s = cleanForm(form);
  if (learnedCode() !== "ko") return learnedGloss(s, words, named);
  if (!containsHangul(s)) return null;
  const found = explain(s, words, named);
  return found ? { form: s, romanization: romanize(s.replace(/^-/, "")), ...found } : null;
}

/** The same for a word in a sentence, where any form can come up: 매워서 is "맵다 + -서 (so) · to be spicy". */
export function glossInSentence(form: string, words: Word[], named = false): Gloss | null {
  const known = gloss(form, words, named);
  if (known || learnedCode() !== "ko") return known;
  const s = cleanForm(form), f = containsHangul(s) ? koreanForm(s, words) : null;
  if (!f) return null;
  const note = endingSays(f, /[?？]/.test(form)), ending = "-" + f.ending, { word } = f, meaning = first(word);
  return { form: s, romanization: romanize(s), word, meaning: f.ending ? t(note ? GLOSS.endingSays : GLOSS.ending, { word: word.hangul, meaning, ending, note }) : `${word.hangul} · ${meaning}` };
}
